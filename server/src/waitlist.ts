import { Router } from 'express';
import { PoolClient } from 'pg';
import { z } from 'zod';
import { requireAdmin } from './auth';
import { pool } from './db';
import { HttpError } from './errors';
import { reserveSeats } from './seats';
import { parseId, positiveInt } from './validation';

const joinSchema = z.object({ tickets: positiveInt('Tickets'), ticketTypeId: z.number().int().optional() });

/**
 * Turns waiting entries into bookings, oldest first, while seats last. An entry that doesn't fit is
 * skipped (a savepoint undoes its partial reservation) so smaller requests behind it still get in.
 * Call inside the transaction that freed the seats.
 */
export async function promoteWaitlist(db: PoolClient, eventId: number) {
  const { rows } = await db.query(
    `SELECT id, user_id, tickets, ticket_type_id FROM waitlist
     WHERE event_id = $1 AND status = 'waiting' ORDER BY created_at, id FOR UPDATE`,
    [eventId],
  );
  for (const w of rows) {
    await db.query('SAVEPOINT promote');
    try {
      const seats = await reserveSeats(db, eventId, w.tickets, w.ticket_type_id);
      const booking = await db.query(
        `INSERT INTO bookings (user_id, event_id, ticket_type_id, tickets, total_price)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [w.user_id, eventId, seats.ticketTypeId, w.tickets, seats.price * w.tickets],
      );
      await db.query(`UPDATE waitlist SET status = 'confirmed', booking_id = $2 WHERE id = $1`, [w.id, booking.rows[0].id]);
      await db.query('RELEASE SAVEPOINT promote');
    } catch (err) {
      if (!(err instanceof HttpError)) throw err;
      await db.query('ROLLBACK TO SAVEPOINT promote');
    }
  }
}

const ENTRY_COLUMNS = `w.id, w.tickets, w.status, w.created_at AS "joinedAt",
  (SELECT COUNT(*)::int FROM waitlist o WHERE o.event_id = w.event_id AND o.status = 'waiting' AND o.id <= w.id) AS position`;

export const waitlistRouter = Router();

waitlistRouter.post('/events/:id/waitlist', async (req, res) => {
  const { tickets, ticketTypeId } = joinSchema.parse(req.body);
  const eventId = parseId(req.params.id, 'Event');
  const { rows } = await pool.query(
    `SELECT e.seats_available AS seats, e.max_per_order AS "maxPerOrder", e.starts_at <= now() AS started,
       (SELECT seats_available FROM ticket_types WHERE id = $2 AND event_id = e.id) AS "tierSeats"
     FROM events e WHERE e.id = $1`,
    [eventId, ticketTypeId ?? null],
  );
  const event = rows[0];
  if (!event) throw new HttpError(404, 'Event not found');
  if (event.started) throw new HttpError(400, 'This event has already started');
  if (tickets > event.maxPerOrder) throw new HttpError(400, `You can book at most ${event.maxPerOrder} tickets for this event`);
  if (event.seats >= tickets && (ticketTypeId === undefined || event.tierSeats >= tickets)) {
    throw new HttpError(400, 'Seats are available, book them instead');
  }

  const inserted = await pool
    .query(
      `INSERT INTO waitlist (event_id, user_id, ticket_type_id, tickets) VALUES ($1, $2, $3, $4) RETURNING id`,
      [eventId, req.user!.id, ticketTypeId ?? null, tickets],
    )
    .catch((err) => {
      if (err.code === '23505') throw new HttpError(409, 'You are already on the waitlist for this event');
      throw err;
    });
  const entry = await pool.query(`SELECT ${ENTRY_COLUMNS} FROM waitlist w WHERE w.id = $1`, [inserted.rows[0].id]);
  res.status(201).json(entry.rows[0]);
});

waitlistRouter.get('/waitlist/me', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${ENTRY_COLUMNS}, json_build_object('id', e.id, 'name', e.name, 'startsAt', e.starts_at) AS event
     FROM waitlist w JOIN events e ON e.id = w.event_id WHERE w.user_id = $1 ORDER BY w.created_at DESC`,
    [req.user!.id],
  );
  res.json(rows);
});

waitlistRouter.delete('/waitlist/:id', async (req, res) => {
  const { rowCount } = await pool.query(
    `UPDATE waitlist SET status = 'left' WHERE id = $1 AND user_id = $2 AND status = 'waiting'`,
    [parseId(req.params.id, 'Waitlist entry'), req.user!.id],
  );
  if (!rowCount) throw new HttpError(404, 'Waitlist entry not found');
  res.status(204).end();
});

waitlistRouter.get('/admin/events/:id/waitlist', requireAdmin, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${ENTRY_COLUMNS}, json_build_object('name', u.name, 'email', u.email) AS user
     FROM waitlist w JOIN users u ON u.id = w.user_id WHERE w.event_id = $1 ORDER BY w.created_at, w.id`,
    [parseId(req.params.id, 'Event')],
  );
  res.json(rows);
});
