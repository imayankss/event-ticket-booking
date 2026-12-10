import { pool } from '../src/db';
import { api, createEvent, resetDb, userAuth } from './helpers';

beforeEach(resetDb);

const book = (eventId: number, auth: string, tickets: number, key?: string) => {
  const req = api().post(`/api/events/${eventId}/book`).set('Authorization', auth);
  if (key) req.set('Idempotency-Key', key);
  return req.send({ tickets });
};

const countBookings = async () => Number((await pool.query('SELECT count(*) FROM bookings')).rows[0].count);

const seatsLeft = async (id: number) =>
  (await pool.query('SELECT seats_available FROM events WHERE id = $1', [id])).rows[0].seats_available;

describe('booking under heavy contention', () => {
  it('sells exactly the available seats when 50 people book at once', async () => {
    const event = await createEvent({ seatsAvailable: 20 });
    const buyers = await Promise.all(Array.from({ length: 50 }, (_, i) => userAuth(`buyer${i}@test.com`)));

    const results = await Promise.all(buyers.map((auth) => book(event.id, auth, 1)));

    expect(results.filter((r) => r.status === 201)).toHaveLength(20);
    expect(results.filter((r) => r.status === 400)).toHaveLength(30);
    expect(await seatsLeft(event.id)).toBe(0);
    expect(await countBookings()).toBe(20);
  }, 30_000); // 50 bcrypt signups take a few seconds
});

describe('Idempotency-Key', () => {
  it('returns the original booking when the same request is retried', async () => {
    const event = await createEvent({ seatsAvailable: 10 });
    const auth = await userAuth();

    const first = await book(event.id, auth, 2, 'checkout-123');
    const retry = await book(event.id, auth, 2, 'checkout-123');

    expect(retry.status).toBe(201);
    expect(retry.body.id).toBe(first.body.id);
    expect(await seatsLeft(event.id)).toBe(8);
    expect(await countBookings()).toBe(1);
  });

  it('books only once when a double click sends both requests at the same time', async () => {
    const event = await createEvent({ seatsAvailable: 10 });
    const auth = await userAuth();

    const results = await Promise.all(Array.from({ length: 5 }, () => book(event.id, auth, 2, 'double-click')));

    expect(new Set(results.map((r) => r.body.id)).size).toBe(1);
    expect(await seatsLeft(event.id)).toBe(8);
    expect(await countBookings()).toBe(1);
  });

  it('keeps keys separate per user', async () => {
    const event = await createEvent({ seatsAvailable: 10 });

    await book(event.id, await userAuth('a@test.com'), 1, 'same-key');
    await book(event.id, await userAuth('b@test.com'), 1, 'same-key');

    expect(await countBookings()).toBe(2);
  });
});
