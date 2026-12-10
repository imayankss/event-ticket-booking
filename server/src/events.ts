import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin } from './auth';
import { pool } from './db';
import { HttpError } from './errors';

export const CATEGORIES = ['concert', 'conference', 'sports', 'theatre'] as const;

const eventSchema = z.object({
  code: z.string().trim().min(1, 'Event code is required'),
  name: z.string().trim().min(1, 'Name is required'),
  venue: z.string().trim().min(1, 'Venue is required'),
  category: z.enum(CATEGORIES, `Category must be one of: ${CATEGORIES.join(', ')}`),
  startsAt: z.iso.datetime({ offset: true, error: 'Date and time must be an ISO date' }),
  price: z.number().min(0, 'Price cannot be negative'),
  seatsAvailable: z.number().int('Seats must be a whole number').min(0, 'Seats cannot be negative'),
});

/** Selects an event row in the API's camelCase shape. */
export const EVENT_COLUMNS = `id, code, name, venue, category, starts_at AS "startsAt",
  price::float8 AS price, seats_available AS "seatsAvailable"`;

/** Postgres raises 23505 when the unique event code constraint is violated. */
const rejectDuplicateCode = (code: string) => (err: { code?: string }) => {
  if (err.code === '23505') throw new HttpError(409, `Event code "${code}" already exists`);
  throw err;
};

export const eventsRouter = Router();

eventsRouter.get('/', async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT ${EVENT_COLUMNS} FROM events WHERE starts_at > now() ORDER BY starts_at`,
  );
  res.json(rows);
});

eventsRouter.post('/', requireAdmin, async (req, res) => {
  const e = eventSchema.parse(req.body);
  const { rows } = await pool
    .query(
      `INSERT INTO events (code, name, venue, category, starts_at, price, seats_available)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${EVENT_COLUMNS}`,
      [e.code, e.name, e.venue, e.category, e.startsAt, e.price, e.seatsAvailable],
    )
    .catch(rejectDuplicateCode(e.code));
  res.status(201).json(rows[0]);
});
