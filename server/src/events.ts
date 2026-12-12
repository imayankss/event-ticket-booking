import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin } from './auth';
import { store } from './cache';
import { pool, withTransaction } from './db';
import { HttpError } from './errors';
import { parseId, positiveInt } from './validation';
import { promoteWaitlist } from './waitlist';

export const CATEGORIES = ['concert', 'conference', 'sports', 'theatre'] as const;

const eventSchema = z.object({
  code: z.string().trim().min(1, 'Event code is required'),
  name: z.string().trim().min(1, 'Name is required'),
  venue: z.string().trim().min(1, 'Venue is required'),
  category: z.enum(CATEGORIES, `Category must be one of: ${CATEGORIES.join(', ')}`),
  startsAt: z.iso.datetime({ offset: true, error: 'Date and time must be an ISO date' }),
  price: z.number().min(0, 'Price cannot be negative'),
  seatsAvailable: z.number().int('Seats must be a whole number').min(0, 'Seats cannot be negative'),
  description: z.string().trim().max(2000, 'Description is too long').optional(),
  imageUrl: z.url('Image must be a valid URL').nullable().optional(),
  maxPerOrder: positiveInt('Max tickets per order').optional(),
  accentColor: z.string().regex(/^#[0-9a-f]{6}$/i, 'Accent colour must be a hex code like #6366f1').nullable().optional(),
  tagline: z.string().trim().max(120, 'Tagline is too long').optional(),
});

const EVENT_DEFAULTS = { description: '', imageUrl: null, maxPerOrder: 10, accentColor: null, tagline: '' };

const searchSchema = z.object({
  name: z.string().optional(),
  venue: z.string().optional(),
  category: z.string().optional(),
  from: z.iso.datetime({ offset: true, error: '"from" must be an ISO date' }).optional(),
  to: z.iso.datetime({ offset: true, error: '"to" must be an ISO date' }).optional(),
  minPrice: z.coerce.number('minPrice must be a number').optional(),
  maxPrice: z.coerce.number('maxPrice must be a number').optional(),
});

/** Selects an event row in the API's camelCase shape. */
export const EVENT_COLUMNS = `id, code, name, venue, category, starts_at AS "startsAt",
  price::float8 AS price, seats_available AS "seatsAvailable", description,
  image_url AS "imageUrl", max_per_order AS "maxPerOrder", accent_color AS "accentColor", tagline`;

/** Postgres raises 23505 when the unique event code constraint is violated. */
const rejectDuplicateCode = (code: string) => (err: { code?: string }) => {
  if (err.code === '23505') throw new HttpError(409, `Event code "${code}" already exists`);
  throw err;
};

export const eventsRouter = Router();

const UPCOMING_KEY = 'events:upcoming';
const UPCOMING_TTL_SECONDS = 60;

/** Drops the cached event list; call after anything that changes events or seats. */
export const invalidateEvents = () => store.del(UPCOMING_KEY);

eventsRouter.get('/', async (_req, res) => {
  const cached = await store.get(UPCOMING_KEY);
  if (cached) return res.json(cached);

  const { rows } = await pool.query(
    `SELECT ${EVENT_COLUMNS} FROM events WHERE starts_at > now() ORDER BY starts_at`,
  );
  await store.set(UPCOMING_KEY, rows, UPCOMING_TTL_SECONDS);
  res.json(rows);
});

eventsRouter.get('/search', async (req, res) => {
  const nonEmpty = Object.entries(req.query).filter(([, v]) => v !== '');
  const f = searchSchema.parse(Object.fromEntries(nonEmpty));
  const where = ['starts_at > now()'];
  const params: unknown[] = [];
  const filter = (value: unknown, sql: string) => {
    if (value === undefined) return;
    params.push(value);
    where.push(sql.replace('?', `$${params.length}`));
  };

  filter(f.name && `%${f.name}%`, 'name ILIKE ?');
  filter(f.venue && `%${f.venue}%`, 'venue ILIKE ?');
  filter(f.category, 'category = ?');
  filter(f.from, 'starts_at >= ?');
  filter(f.to, 'starts_at <= ?');
  filter(f.minPrice, 'price >= ?');
  filter(f.maxPrice, 'price <= ?');

  const { rows } = await pool.query(
    `SELECT ${EVENT_COLUMNS} FROM events WHERE ${where.join(' AND ')} ORDER BY starts_at`,
    params,
  );
  res.json(rows);
});

eventsRouter.post('/', requireAdmin, async (req, res) => {
  const e = { ...EVENT_DEFAULTS, ...eventSchema.parse(req.body) };
  const { rows } = await pool
    .query(
      `INSERT INTO events (code, name, venue, category, starts_at, price, seats_available,
         description, image_url, max_per_order, accent_color, tagline)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING ${EVENT_COLUMNS}`,
      [e.code, e.name, e.venue, e.category, e.startsAt, e.price, e.seatsAvailable,
        e.description, e.imageUrl, e.maxPerOrder, e.accentColor, e.tagline],
    )
    .catch(rejectDuplicateCode(e.code));
  await invalidateEvents();
  res.status(201).json(rows[0]);
});

/** Maps API field names to database columns for partial updates. */
const COLUMNS: Record<string, string> = {
  code: 'code', name: 'name', venue: 'venue', category: 'category',
  startsAt: 'starts_at', price: 'price', seatsAvailable: 'seats_available',
  description: 'description', imageUrl: 'image_url', maxPerOrder: 'max_per_order',
  accentColor: 'accent_color', tagline: 'tagline',
};


eventsRouter.get('/:id', async (req, res) => {
  const { rows } = await pool.query(`SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1`, [
    parseId(req.params.id, 'Event'),
  ]);
  if (!rows[0]) throw new HttpError(404, 'Event not found');
  res.json(rows[0]);
});

/** Organizer announcements for an event, newest first. */
eventsRouter.get('/:id/messages', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, body, created_at AS "createdAt" FROM event_messages WHERE event_id = $1 ORDER BY created_at DESC, id DESC`,
    [parseId(req.params.id, 'Event')],
  );
  res.json(rows);
});

eventsRouter.put('/:id', requireAdmin, async (req, res) => {
  const changes = Object.entries(eventSchema.partial().parse(req.body));
  if (!changes.length) throw new HttpError(400, 'Nothing to update');

  const set = changes.map(([field], i) => `${COLUMNS[field]} = $${i + 2}`).join(', ');
  const { rows } = await pool
    .query(`UPDATE events SET ${set} WHERE id = $1 RETURNING ${EVENT_COLUMNS}`, [
      parseId(req.params.id, 'Event'),
      ...changes.map(([, value]) => value),
    ])
    .catch(rejectDuplicateCode(req.body.code));
  if (!rows[0]) throw new HttpError(404, 'Event not found');
  await invalidateEvents();
  res.json(rows[0]);
});

const addSeatsSchema = z.object({ seats: positiveInt('Seats') });

eventsRouter.post('/:id/add-seats', requireAdmin, async (req, res) => {
  const { seats } = addSeatsSchema.parse(req.body);
  const id = parseId(req.params.id, 'Event');
  // New seats go to the waitlist first, in the same transaction.
  const found = await withTransaction(async (db) => {
    const { rowCount } = await db.query('UPDATE events SET seats_available = seats_available + $2 WHERE id = $1', [id, seats]);
    if (rowCount) await promoteWaitlist(db, id);
    return rowCount;
  });
  if (!found) throw new HttpError(404, 'Event not found');
  await invalidateEvents();
  const { rows } = await pool.query(`SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1`, [id]);
  res.json(rows[0]);
});

eventsRouter.delete('/:id', requireAdmin, async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM events WHERE id = $1', [parseId(req.params.id, 'Event')]);
  if (!rowCount) throw new HttpError(404, 'Event not found');
  await invalidateEvents();
  res.status(204).end();
});
