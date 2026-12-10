import bcrypt from 'bcryptjs';
import { RequestHandler, Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { store } from './cache';
import { pool } from './db';
import { HttpError } from './errors';

export type Role = 'user' | 'admin';
export interface AuthUser { id: number; name: string; email: string; role: Role }

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  email: z.email('A valid email is required').toLowerCase(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const loginSchema = z.object({
  email: z.string().toLowerCase(),
  password: z.string(),
});

const signToken = (user: AuthUser) =>
  jwt.sign(user, process.env.JWT_SECRET!, { expiresIn: '7d' });

export const authRouter = Router();

authRouter.post('/register', async (req, res) => {
  const { name, email, password } = registerSchema.parse(req.body);
  const hash = await bcrypt.hash(password, 10);
  const { rows } = await pool.query<AuthUser>(
    `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING RETURNING id, name, email, role`,
    [name, email, hash],
  );
  if (!rows[0]) throw new HttpError(409, 'Email is already registered');
  res.status(201).json({ token: signToken(rows[0]), user: rows[0] });
});

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_SECONDS = 15 * 60;

authRouter.post('/login', async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const failsKey = `login-fails:${email}`;
  if (((await store.get<number>(failsKey)) ?? 0) >= MAX_FAILED_LOGINS) {
    throw new HttpError(429, 'Too many failed login attempts. Try again in 15 minutes.');
  }

  const { rows } = await pool.query(
    'SELECT id, name, email, role, password_hash FROM users WHERE email = $1',
    [email],
  );
  const { password_hash, ...user } = rows[0] ?? {};
  if (!rows[0] || !(await bcrypt.compare(password, password_hash))) {
    await store.incr(failsKey, LOCKOUT_SECONDS);
    throw new HttpError(401, 'Invalid email or password');
  }
  res.json({ token: signToken(user), user });
});

declare global {
  namespace Express {
    interface Request { user?: AuthUser }
  }
}

/** Rejects requests without a valid `Authorization: Bearer <jwt>` header. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const token = req.headers.authorization?.replace(/^Bearer /, '');
  try {
    req.user = jwt.verify(token ?? '', process.env.JWT_SECRET!) as AuthUser;
  } catch {
    throw new HttpError(401, 'Please log in to continue');
  }
  next();
};

/** Must run after requireAuth. */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (req.user?.role !== 'admin') throw new HttpError(403, 'Admins only');
  next();
};
