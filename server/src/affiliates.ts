import { Router } from 'express';
import { PoolClient } from 'pg';
import { z } from 'zod';
import { requireAdmin } from './auth';
import { pool } from './db';
import { HttpError } from './errors';
import { parseId } from './validation';

const affiliateSchema = z.object({
  code: z.string().trim().toUpperCase().min(1, 'Code is required').max(40),
  name: z.string().trim().min(1, 'Name is required').max(100),
});

/** Returns the affiliate code a booking should be credited to, or null for an unknown ref. */
export async function matchAffiliate(db: PoolClient, eventId: number, ref?: string) {
  if (!ref) return null;
  const { rows } = await db.query('SELECT code FROM affiliates WHERE event_id = $1 AND code = $2', [
    eventId, ref.trim().toUpperCase(),
  ]);
  return rows[0]?.code ?? null;
}

export const affiliatesRouter = Router();

affiliatesRouter.post('/admin/events/:id/affiliates', requireAdmin, async (req, res) => {
  const a = affiliateSchema.parse(req.body);
  const { rows } = await pool
    .query('INSERT INTO affiliates (event_id, code, name) VALUES ($1, $2, $3) RETURNING id, code, name', [
      parseId(req.params.id, 'Event'), a.code, a.name,
    ])
    .catch((err) => {
      if (err.code === '23505') throw new HttpError(409, `Affiliate code "${a.code}" already exists`);
      if (err.code === '23503') throw new HttpError(404, 'Event not found');
      throw err;
    });
  res.status(201).json(rows[0]);
});

affiliatesRouter.get('/admin/events/:id/affiliates', requireAdmin, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT a.id, a.code, a.name,
       count(b.id)::int AS orders,
       COALESCE(sum(b.tickets), 0)::int AS tickets,
       COALESCE(sum(b.total_price), 0)::float8 AS revenue
     FROM affiliates a
     LEFT JOIN bookings b ON b.event_id = a.event_id AND b.affiliate_code = a.code AND b.status = 'confirmed'
     WHERE a.event_id = $1 GROUP BY a.id ORDER BY a.code`,
    [parseId(req.params.id, 'Event')],
  );
  res.json(rows);
});
