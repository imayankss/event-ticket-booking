import bcrypt from 'bcryptjs';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { pool } from './db';
import { HttpError } from './errors';

export type Role = 'user' | 'admin';
export interface AuthUser { id: number; name: string; email: string; role: Role }

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  email: z.email('A valid email is required').toLowerCase(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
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
