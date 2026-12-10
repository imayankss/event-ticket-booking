import { adminAuth, api, createEvent, inDays, resetDb, userAuth } from './helpers';

beforeEach(resetDb);

/** Reads an event's current seat count as the admin sees it. */
const seatsOf = async (id: number) => {
  const res = await api().get('/api/events/search').set('Authorization', await adminAuth());
  return res.body.find((e: { id: number }) => e.id === id)?.seatsAvailable;
};

const book = (eventId: number, auth: string, tickets: unknown) =>
  api().post(`/api/events/${eventId}/book`).set('Authorization', auth).send({ tickets });

describe('POST /api/events/:id/book', () => {
  it('books tickets, stores the total price and reduces seats', async () => {
    const event = await createEvent({ price: 40, seatsAvailable: 10 });
    const res = await book(event.id, await userAuth(), 3);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ tickets: 3, totalPrice: 120, status: 'confirmed', event: { id: event.id } });
    expect(new Date(res.body.bookedAt).getTime()).toBeLessThanOrEqual(Date.now());
    expect(await seatsOf(event.id)).toBe(7);
  });

  it.each([0, -1, 1.5, '2', undefined])('rejects %p tickets without changing seats', async (tickets) => {
    const event = await createEvent({ seatsAvailable: 10 });
    const res = await book(event.id, await userAuth(), tickets);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/whole number of at least 1/i);
    expect(await seatsOf(event.id)).toBe(10);
  });

  it('rejects more tickets than seats available', async () => {
    const event = await createEvent({ seatsAvailable: 2 });
    const res = await book(event.id, await userAuth(), 3);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/only 2 seats/i);
    expect(await seatsOf(event.id)).toBe(2);
  });

  it('rejects booking an event that has already started', async () => {
    const event = await createEvent({ startsAt: inDays(-1) });
    const res = await book(event.id, await userAuth(), 1);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already started/i);
  });

  it('returns 404 for an unknown event', async () => {
    expect((await book(999, await userAuth(), 1)).status).toBe(404);
  });

  it('keeps the price paid even if the ticket price changes later', async () => {
    const event = await createEvent({ price: 40 });
    const auth = await userAuth();
    await book(event.id, auth, 2);
    await api().put(`/api/events/${event.id}`).set('Authorization', await adminAuth()).send({ price: 99 });

    const res = await api().get('/api/bookings/me').set('Authorization', auth);
    expect(res.body[0].totalPrice).toBe(80);
  });

  it('never oversells when people book the last seats at the same time', async () => {
    const event = await createEvent({ seatsAvailable: 3 });
    const [a, b] = [await userAuth('a@test.com'), await userAuth('b@test.com')];

    const results = await Promise.all([book(event.id, a, 2), book(event.id, b, 2)]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
    expect(await seatsOf(event.id)).toBe(1);
  });
});

describe('POST /api/events/:id/add-seats', () => {
  const addSeats = async (eventId: number, auth: string, seats: unknown) =>
    api().post(`/api/events/${eventId}/add-seats`).set('Authorization', auth).send({ seats });

  it('lets an admin add seats', async () => {
    const event = await createEvent({ seatsAvailable: 10 });
    const res = await addSeats(event.id, await adminAuth(), 50);

    expect(res.status).toBe(200);
    expect(res.body.seatsAvailable).toBe(60);
  });

  it.each([0, -5, 2.5])('rejects %p seats', async (seats) => {
    const event = await createEvent();
    expect((await addSeats(event.id, await adminAuth(), seats)).status).toBe(400);
  });

  it('forbids normal users', async () => {
    const event = await createEvent();
    expect((await addSeats(event.id, await userAuth(), 5)).status).toBe(403);
  });

  it('returns 404 for an unknown event', async () => {
    expect((await addSeats(999, await adminAuth(), 5)).status).toBe(404);
  });
});

describe('GET /api/bookings/me', () => {
  it("lists only the logged-in user's bookings, newest first, with event details", async () => {
    const event = await createEvent({ name: 'Rock Night', venue: 'Arena' });
    const [me, other] = [await userAuth('me@test.com'), await userAuth('other@test.com')];
    await book(event.id, me, 1);
    await book(event.id, other, 1);
    await book(event.id, me, 2);

    const res = await api().get('/api/bookings/me').set('Authorization', me);

    expect(res.status).toBe(200);
    expect(res.body.map((b: { tickets: number }) => b.tickets)).toEqual([2, 1]);
    expect(res.body[0].event).toMatchObject({ name: 'Rock Night', venue: 'Arena' });
  });

  it('requires a token', async () => {
    expect((await api().get('/api/bookings/me')).status).toBe(401);
  });
});

describe('POST /api/bookings/:id/cancel', () => {
  const cancel = (bookingId: number, auth: string) =>
    api().post(`/api/bookings/${bookingId}/cancel`).set('Authorization', auth);

  it('cancels the booking and returns its tickets to the event', async () => {
    const event = await createEvent({ seatsAvailable: 10 });
    const auth = await userAuth();
    const booking = (await book(event.id, auth, 4)).body;

    const res = await cancel(booking.id, auth);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('cancelled');
    expect(await seatsOf(event.id)).toBe(10);
  });

  it('cannot cancel the same booking twice', async () => {
    const event = await createEvent({ seatsAvailable: 10 });
    const auth = await userAuth();
    const booking = (await book(event.id, auth, 4)).body;
    await cancel(booking.id, auth);

    const res = await cancel(booking.id, auth);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already cancelled/i);
    expect(await seatsOf(event.id)).toBe(10);
  });

  it("forbids cancelling someone else's booking", async () => {
    const event = await createEvent();
    const booking = (await book(event.id, await userAuth('owner@test.com'), 1)).body;

    const res = await cancel(booking.id, await userAuth('thief@test.com'));
    expect(res.status).toBe(403);
  });

  it('cannot cancel once the event has started', async () => {
    const event = await createEvent();
    const auth = await userAuth();
    const booking = (await book(event.id, auth, 1)).body;
    await api().put(`/api/events/${event.id}`).set('Authorization', await adminAuth()).send({ startsAt: inDays(-1) });

    const res = await cancel(booking.id, auth);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already started/i);
  });

  it('returns 404 for an unknown booking', async () => {
    expect((await cancel(999, await userAuth())).status).toBe(404);
  });
});

describe('per-order limit', () => {
  it('rejects booking more tickets than the event allows per order', async () => {
    const event = await createEvent({ seatsAvailable: 100, maxPerOrder: 4 });
    const res = await book(event.id, await userAuth(), 5);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/at most 4 tickets/i);
    expect(await seatsOf(event.id)).toBe(100);
  });
});

describe('ticket code', () => {
  it('gives every booking a unique, human-friendly ticket code for its QR ticket', async () => {
    const event = await createEvent();
    const auth = await userAuth();
    const [a, b] = [(await book(event.id, auth, 1)).body, (await book(event.id, auth, 1)).body];

    expect(a.ticketCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(a.ticketCode).not.toBe(b.ticketCode);
  });
});
