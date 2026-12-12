import { pool } from '../src/db';
import { adminAuth, api, createEvent, resetDb, userAuth } from './helpers';

beforeEach(resetDb);

const join = (eventId: number, auth: string, body: object) =>
  api().post(`/api/events/${eventId}/waitlist`).set('Authorization', auth).send(body);
const book = async (eventId: number, auth: string, tickets: number) =>
  (await api().post(`/api/events/${eventId}/book`).set('Authorization', auth).send({ tickets })).body;
const myWaitlist = async (auth: string) => (await api().get('/api/waitlist/me').set('Authorization', auth)).body;
const seats = async (id: number) =>
  (await pool.query('SELECT seats_available FROM events WHERE id = $1', [id])).rows[0].seats_available;

describe('joining the waitlist', () => {
  it('queues a user when there are not enough seats', async () => {
    const event = await createEvent({ seatsAvailable: 1 });
    const res = await join(event.id, await userAuth(), { tickets: 2 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ tickets: 2, status: 'waiting', position: 1 });
  });

  it('refuses when seats are available', async () => {
    const event = await createEvent({ seatsAvailable: 5 });
    const res = await join(event.id, await userAuth(), { tickets: 2 });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/seats are available/i);
  });

  it('refuses a second entry for the same event', async () => {
    const event = await createEvent({ seatsAvailable: 0 });
    const auth = await userAuth();
    await join(event.id, auth, { tickets: 1 });

    expect((await join(event.id, auth, { tickets: 1 })).status).toBe(409);
  });

  it('respects the per-order limit', async () => {
    const event = await createEvent({ seatsAvailable: 0, maxPerOrder: 2 });
    expect((await join(event.id, await userAuth(), { tickets: 3 })).status).toBe(400);
  });

  it('lets a user see and leave their waitlist entries', async () => {
    const event = await createEvent({ seatsAvailable: 0 });
    const auth = await userAuth();
    const entry = (await join(event.id, auth, { tickets: 1 })).body;

    expect(await myWaitlist(auth)).toEqual([expect.objectContaining({ id: entry.id, status: 'waiting', event: expect.objectContaining({ id: event.id }) })]);

    expect((await api().delete(`/api/waitlist/${entry.id}`).set('Authorization', auth)).status).toBe(204);
    expect((await myWaitlist(auth))[0].status).toBe('left');
  });
});

describe('automatic confirmation', () => {
  it('confirms waiting entries in order when a booking is cancelled, skipping ones that do not fit', async () => {
    const event = await createEvent({ seatsAvailable: 3, price: 100 });
    const holder = await userAuth('holder@test.com');
    const booking = await book(event.id, holder, 3);
    const [a, b, c] = [await userAuth('a@test.com'), await userAuth('b@test.com'), await userAuth('c@test.com')];
    await join(event.id, a, { tickets: 2 });
    await join(event.id, b, { tickets: 2 });
    await join(event.id, c, { tickets: 1 });

    await api().post(`/api/bookings/${booking.id}/cancel`).set('Authorization', holder);

    expect((await myWaitlist(a))[0].status).toBe('confirmed');
    expect((await myWaitlist(b))[0].status).toBe('waiting');
    expect((await myWaitlist(c))[0].status).toBe('confirmed');
    const aBookings = (await api().get('/api/bookings/me').set('Authorization', a)).body;
    expect(aBookings).toEqual([expect.objectContaining({ tickets: 2, totalPrice: 200, status: 'confirmed' })]);
    expect(await seats(event.id)).toBe(0);
  });

  it('confirms waiting entries when an admin adds seats', async () => {
    const event = await createEvent({ seatsAvailable: 0 });
    const a = await userAuth('a@test.com');
    await join(event.id, a, { tickets: 2 });

    await api().post(`/api/events/${event.id}/add-seats`).set('Authorization', await adminAuth()).send({ seats: 5 });

    expect((await myWaitlist(a))[0].status).toBe('confirmed');
    expect(await seats(event.id)).toBe(3);
  });

  it('shows admins the queue', async () => {
    const event = await createEvent({ seatsAvailable: 0 });
    await join(event.id, await userAuth('a@test.com'), { tickets: 2 });

    const res = await api().get(`/api/admin/events/${event.id}/waitlist`).set('Authorization', await adminAuth());
    expect(res.body).toEqual([expect.objectContaining({ tickets: 2, status: 'waiting', user: expect.objectContaining({ email: 'a@test.com' }) })]);
  });
});
