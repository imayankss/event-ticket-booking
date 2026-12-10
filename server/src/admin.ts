import { Router } from 'express';
import { z } from 'zod';
import { pool } from './db';
import { HttpError } from './errors';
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

const checkInSchema = z.object({ ticketCode: z.string().trim().toUpperCase().min(1, 'Ticket code is required') });

/** Marks a ticket as used at the door. The conditional UPDATE makes a double check-in impossible. */
adminRouter.post('/check-in', async (req, res) => {
  const { ticketCode } = checkInSchema.parse(req.body);
  const updated = await pool.query(
    `UPDATE bookings SET checked_in_at = now()
     WHERE ticket_code = $1 AND status = 'confirmed' AND checked_in_at IS NULL RETURNING id`,
    [ticketCode],
  );

  if (!updated.rows[0]) {
    const { rows } = await pool.query('SELECT status, checked_in_at FROM bookings WHERE ticket_code = $1', [ticketCode]);
    if (!rows[0]) throw new HttpError(404, 'No ticket with that code');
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
