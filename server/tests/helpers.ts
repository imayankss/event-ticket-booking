import request from 'supertest';
import { app } from '../src/app';
import { MemoryStore, store } from '../src/cache';
import { ensureSchema, pool, seedAdmin } from '../src/db';

export const api = () => request(app);

/** Empties every table (keeping the admin) so each test starts from a clean database. */
export async function resetDb() {
  await ensureSchema();
  await pool.query('TRUNCATE schedule_items, affiliates, booking_answers, questions, waitlist, bookings, ticket_types, events, users, promo_codes RESTART IDENTITY CASCADE');
  await seedAdmin();
  (store as MemoryStore).clear();
}

afterAll(() => pool.end());

/** Logs in as the seeded admin and returns a bearer header value. */
export async function adminAuth() {
  const res = await api().post('/api/auth/login').send({ email: 'admin@test.com', password: 'admin-pass' });
  return `Bearer ${res.body.token}`;
}

/** Registers a normal user and returns a bearer header value. */
export async function userAuth(email = 'user@test.com') {
  const res = await api().post('/api/auth/register').send({ name: 'User', email, password: 'secret123' });
  return `Bearer ${res.body.token}`;
}

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

/** A valid event payload; override any field per test. */
export const eventInput = (overrides: Record<string, unknown> = {}) => ({
  code: 'ROCK-01',
  name: 'Rock Night',
  venue: 'Arena',
  category: 'concert',
  startsAt: inDays(10),
  price: 50,
  seatsAvailable: 100,
  description: 'An evening of live rock.',
  imageUrl: 'https://images.example.com/rock.jpg',
  maxPerOrder: 10,
  accentColor: null,
  tagline: '',
  ...overrides,
});

/** Creates an event as admin and returns it. */
export async function createEvent(overrides: Record<string, unknown> = {}) {
  const res = await api().post('/api/events').set('Authorization', await adminAuth()).send(eventInput(overrides));
  return res.body;
}

export { inDays };
