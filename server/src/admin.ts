import { Router } from 'express';
import { z } from 'zod';
import { pool } from './db';
import { HttpError } from './errors';
import { cancelBooking } from './bookings';
import { EVENT_COLUMNS } from './events';
import { parseId } from './validation';

export const adminRouter = Router();

/** Sales per event (confirmed bookings only) plus overall totals for the dashboard. */
adminRouter.get('/stats', async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT e.id, e.code, e.name, e.category, e.starts_at AS "startsAt", e.seats_available AS "seatsAvailable",
      COALESCE(SUM(b.tickets), 0)::int AS "ticketsSold",
      COALESCE(SUM(b.total_price), 0)::float8 AS revenue,
      COUNT(b.id)::int AS bookings
    FROM events e LEFT JOIN bookings b ON b.event_id = e.id AND b.status = 'confirmed'
    GROUP BY e.id ORDER BY revenue DESC, e.starts_at`);

  const events = rows.map(({ bookings, ...e }) => ({
    ...e,
    occupancy: Math.round((e.ticketsSold / (e.ticketsSold + e.seatsAvailable || 1)) * 100),
  }));
  const sum = (key: 'revenue' | 'bookings' | 'ticketsSold') => rows.reduce((total, e) => total + e[key], 0);

  res.json({
    totals: {
      revenue: sum('revenue'),
      ticketsSold: sum('ticketsSold'),
      bookings: sum('bookings'),
      upcomingEvents: rows.filter((e) => e.startsAt > new Date()).length,
    },
    events,
  });
});

const checkInSchema = z.object({
  ticketCode: z.string().trim().toUpperCase().min(1, 'Ticket code is required'),
  eventId: z.number().int().optional(), // set by an event's check-in list to reject other events' tickets
});

/** Marks a ticket as used at the door. The conditional UPDATE makes a double check-in impossible. */
adminRouter.post('/check-in', async (req, res) => {
  const { ticketCode, eventId = null } = checkInSchema.parse(req.body);
  const updated = await pool.query(
    `UPDATE bookings SET checked_in_at = now()
     WHERE ticket_code = $1 AND status = 'confirmed' AND checked_in_at IS NULL
       AND ($2::int IS NULL OR event_id = $2) RETURNING id`,
    [ticketCode, eventId],
  );

  if (!updated.rows[0]) {
    const { rows } = await pool.query('SELECT status, checked_in_at, event_id FROM bookings WHERE ticket_code = $1', [ticketCode]);
    if (!rows[0]) throw new HttpError(404, 'No ticket with that code');
    if (eventId !== null && rows[0].event_id !== eventId) throw new HttpError(400, 'This ticket is for a different event');
    if (rows[0].status === 'cancelled') throw new HttpError(400, 'This booking was cancelled');
    throw new HttpError(409, `Already checked in at ${rows[0].checked_in_at.toISOString()}`);
  }

  const { rows } = await pool.query(
    `SELECT b.ticket_code AS "ticketCode", b.tickets, b.checked_in_at AS "checkedInAt",
       json_build_object('name', u.name, 'email', u.email) AS attendee,
       json_build_object('id', e.id, 'name', e.name, 'startsAt', e.starts_at) AS event
     FROM bookings b JOIN users u ON u.id = b.user_id JOIN events e ON e.id = b.event_id
     WHERE b.id = $1`,
    [updated.rows[0].id],
  );
  res.json(rows[0]);
});

/** Quotes a CSV field when it contains a comma, quote or newline. */
const csvField = (value: unknown) => {
  const text = value instanceof Date ? value.toISOString() : String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

adminRouter.get('/events/:id/attendees.csv', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT u.name, u.email, b.tickets, b.total_price::float8 AS total_price, b.ticket_code,
       b.status, b.checked_in_at, b.booked_at
     FROM bookings b JOIN users u ON u.id = b.user_id
     WHERE b.event_id = $1 ORDER BY b.booked_at`,
    [parseId(req.params.id, 'Event')],
  );
  const columns = ['name', 'email', 'tickets', 'total_price', 'ticket_code', 'status', 'checked_in_at', 'booked_at'];
  const lines = [columns.join(','), ...rows.map((r) => columns.map((c) => csvField(r[c])).join(','))];

  res.type('text/csv').attachment(`attendees-event-${req.params.id}.csv`).send(lines.join('\n') + '\n');
});

/** Ensures the event exists and returns it, so per-event pages 404 cleanly. */
async function findEvent(rawId: string) {
  const { rows } = await pool.query(`SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1`, [parseId(rawId, 'Event')]);
  if (!rows[0]) throw new HttpError(404, 'Event not found');
  return rows[0];
}

/** Everything the per-event dashboard and sidebar badges need, in one call. */
adminRouter.get('/events/:id/summary', async (req, res) => {
  const event = await findEvent(req.params.id);
  const [totals, daily, promos] = await Promise.all([
    pool.query(
      `SELECT
         COALESCE(SUM(total_price) FILTER (WHERE status = 'confirmed'), 0)::float8 AS revenue,
         COALESCE(SUM(tickets) FILTER (WHERE status = 'confirmed'), 0)::int AS "ticketsSold",
         COALESCE(SUM(tickets) FILTER (WHERE status = 'confirmed' AND checked_in_at IS NOT NULL), 0)::int AS "checkedIn",
         COUNT(*)::int AS orders,
         COUNT(DISTINCT user_id) FILTER (WHERE status = 'confirmed')::int AS attendees
       FROM bookings WHERE event_id = $1`,
      [event.id],
    ),
    pool.query(
      `SELECT to_char(booked_at, 'YYYY-MM-DD') AS day, SUM(tickets)::int AS tickets, SUM(total_price)::float8 AS revenue
       FROM bookings WHERE event_id = $1 AND status = 'confirmed' GROUP BY day ORDER BY day`,
      [event.id],
    ),
    pool.query(
      `SELECT promo_code AS code, COUNT(*)::int AS bookings, SUM(discount)::float8 AS discount
       FROM bookings WHERE event_id = $1 AND status = 'confirmed' AND promo_code IS NOT NULL
       GROUP BY promo_code ORDER BY bookings DESC`,
      [event.id],
    ),
  ]);
  res.json({ event, ...totals.rows[0], dailySales: daily.rows, promoUsage: promos.rows });
});

const ordersQuery = z.object({
  status: z.enum(['confirmed', 'cancelled']).optional(),
  q: z.string().trim().optional(),
});

adminRouter.get('/events/:id/orders', async (req, res) => {
  const event = await findEvent(req.params.id);
  const { status, q } = ordersQuery.parse(req.query);
  const { rows } = await pool.query(
    `SELECT b.id, b.ticket_code AS "ticketCode", b.tickets, b.total_price::float8 AS "totalPrice",
       b.discount::float8 AS discount, b.promo_code AS "promoCode", b.status,
       b.booked_at AS "bookedAt", b.checked_in_at AS "checkedInAt",
       json_build_object('name', u.name, 'email', u.email) AS attendee,
       COALESCE((SELECT json_agg(json_build_object('label', q.label, 'answer', a.answer) ORDER BY q.id)
         FROM booking_answers a JOIN questions q ON q.id = a.question_id WHERE a.booking_id = b.id), '[]') AS answers,
       (SELECT json_build_object('id', t.id, 'name', t.name) FROM ticket_types t WHERE t.id = b.ticket_type_id) AS "ticketType"
     FROM bookings b JOIN users u ON u.id = b.user_id
     WHERE b.event_id = $1
       AND ($2::text IS NULL OR b.status = $2)
       AND ($3::text IS NULL OR u.name ILIKE '%' || $3 || '%' OR u.email ILIKE '%' || $3 || '%' OR b.ticket_code ILIKE '%' || $3 || '%')
     ORDER BY b.booked_at DESC, b.id DESC`,
    [event.id, status ?? null, q || null],
  );
  res.json(rows);
});

adminRouter.post('/bookings/:id/cancel', async (req, res) => {
  res.json(await cancelBooking(parseId(req.params.id, 'Booking')));
});

const messageSchema = z.object({ body: z.string().trim().min(1, 'Message cannot be empty').max(1000, 'Message is too long') });

adminRouter.post('/events/:id/messages', async (req, res) => {
  const event = await findEvent(req.params.id);
  const { body } = messageSchema.parse(req.body);
  const { rows } = await pool.query(
    `INSERT INTO event_messages (event_id, body) VALUES ($1, $2) RETURNING id, body, created_at AS "createdAt"`,
    [event.id, body],
  );
  res.status(201).json(rows[0]);
});
