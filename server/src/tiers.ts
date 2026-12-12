import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin } from './auth';
import { pool, withTransaction } from './db';
import { HttpError } from './errors';
import { invalidateEvents } from './events';
import { parseId, positiveInt } from './validation';
import { promoteWaitlist } from './waitlist';

const COLUMNS = `id, name, price::float8 AS price, seats_available AS "seatsAvailable"`;

const tierSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60),
  price: z.number().min(0, 'Price cannot be negative'),
  seats: positiveInt('Seats'),
});

/** Ticket tiers (e.g. VIP, General) with their own price and seat cap within the event. */
export const tiersRouter = Router();

tiersRouter.get('/events/:id/ticket-types', async (req, res) => {
  const { rows } = await pool.query(`SELECT ${COLUMNS} FROM ticket_types WHERE event_id = $1 ORDER BY price DESC, id`, [
    parseId(req.params.id, 'Event'),
  ]);
  res.json(rows);
});

tiersRouter.post('/admin/events/:id/ticket-types', requireAdmin, async (req, res) => {
  const t = tierSchema.parse(req.body);
  const { rows } = await pool
    .query(
      `INSERT INTO ticket_types (event_id, name, price, seats_available) VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
      [parseId(req.params.id, 'Event'), t.name, t.price, t.seats],
    )
    .catch((err) => {
      if (err.code === '23503') throw new HttpError(404, 'Event not found');
      throw err;
    });
  await invalidateEvents();
  res.status(201).json(rows[0]);
});

tiersRouter.put('/admin/ticket-types/:id', requireAdmin, async (req, res) => {
  const t = tierSchema.partial().parse(req.body);
  const { rows } = await pool.query(
    `UPDATE ticket_types SET name = COALESCE($2, name), price = COALESCE($3, price),
       seats_available = COALESCE($4, seats_available)
     WHERE id = $1 RETURNING ${COLUMNS}`,
    [parseId(req.params.id, 'Ticket type'), t.name ?? null, t.price ?? null, t.seats ?? null],
  );
  if (!rows[0]) throw new HttpError(404, 'Ticket type not found');
  // More tier seats may let waiting buyers in.
  await withTransaction(async (db) => {
    const { rows: owner } = await db.query('SELECT event_id FROM ticket_types WHERE id = $1', [rows[0].id]);
    await promoteWaitlist(db, owner[0].event_id);
  });
  await invalidateEvents();
  res.json(rows[0]);
});
