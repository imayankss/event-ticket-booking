import { Router } from 'express';
import { PoolClient } from 'pg';
import { z } from 'zod';
import { requireAdmin } from './auth';
import { pool } from './db';
import { HttpError } from './errors';

const PROMO_COLUMNS = `code, kind, amount::float8 AS amount, max_uses AS "maxUses", uses, expires_at AS "expiresAt"`;

/** A code is usable while it hasn't expired and hasn't hit its usage limit. */
const USABLE = `(expires_at IS NULL OR expires_at > now()) AND (max_uses IS NULL OR uses < max_uses)`;

const promoSchema = z
  .object({
    code: z.string().trim().toUpperCase().min(1, 'Code is required'),
    kind: z.enum(['percent', 'fixed'], 'Kind must be "percent" or "fixed"'),
    amount: z.number().positive('Amount must be more than 0'),
    maxUses: z.number().int().min(1, 'Max uses must be at least 1').nullable().default(null),
    expiresAt: z.iso.datetime({ offset: true, error: 'Expiry must be an ISO date' }).nullable().default(null),
  })
  .refine((p) => p.kind === 'fixed' || p.amount <= 100, 'A percentage discount cannot exceed 100');

/**
 * Atomically claims one use of a promo code inside the booking transaction and returns the discount.
 * The conditional UPDATE means concurrent bookings can never exceed `max_uses`.
 */
export async function redeemPromo(db: PoolClient, rawCode: string, subtotal: number) {
  const code = rawCode.trim().toUpperCase();
  const { rows } = await db.query(
    `UPDATE promo_codes SET uses = uses + 1 WHERE code = $1 AND ${USABLE} RETURNING kind, amount::float8 AS amount`,
    [code],
  );
  if (!rows[0]) throw new HttpError(400, 'This promo code is invalid, expired or used up');
  const { kind, amount } = rows[0];
  const discount = kind === 'percent' ? (subtotal * amount) / 100 : amount;
  return { code, discount: Math.round(Math.min(discount, subtotal) * 100) / 100 };
}

export const promosRouter = Router();

promosRouter.post('/admin/promo-codes', requireAdmin, async (req, res) => {
  const p = promoSchema.parse(req.body);
  const { rows } = await pool
    .query(
      `INSERT INTO promo_codes (code, kind, amount, max_uses, expires_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING ${PROMO_COLUMNS}`,
      [p.code, p.kind, p.amount, p.maxUses, p.expiresAt],
    )
    .catch((err) => {
      if (err.code === '23505') throw new HttpError(409, `Promo code "${p.code}" already exists`);
      throw err;
    });
  res.status(201).json(rows[0]);
});

promosRouter.get('/admin/promo-codes', requireAdmin, async (_req, res) => {
  const { rows } = await pool.query(`SELECT ${PROMO_COLUMNS} FROM promo_codes ORDER BY created_at DESC`);
  res.json(rows);
});

/** Lets the booking dialog preview a discount before the user confirms. */
promosRouter.get('/promo-codes/:code', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT code, kind, amount::float8 AS amount FROM promo_codes WHERE code = $1 AND ${USABLE}`,
    [req.params.code.trim().toUpperCase()],
  );
  if (!rows[0]) throw new HttpError(404, 'This promo code is invalid, expired or used up');
  res.json(rows[0]);
});
