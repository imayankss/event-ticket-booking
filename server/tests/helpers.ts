import request from 'supertest';
import { app } from '../src/app';
import { ensureSchema, pool, seedAdmin } from '../src/db';

export const api = () => request(app);

/** Empties every table (keeping the admin) so each test starts from a clean database. */
export async function resetDb() {
  await ensureSchema();
  await pool.query('TRUNCATE bookings, events, users RESTART IDENTITY CASCADE');
  await seedAdmin();
}

afterAll(() => pool.end());
