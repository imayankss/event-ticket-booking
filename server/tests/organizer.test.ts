import { adminAuth, api, createEvent, resetDb, userAuth } from './helpers';

beforeEach(resetDb);

const book = async (eventId: number, auth: string, tickets: number, promoCode?: string) =>
  (await api().post(`/api/events/${eventId}/book`).set('Authorization', auth).send({ tickets, promoCode })).body;

const asAdmin = async (method: 'get' | 'post', path: string, body?: object) =>
  api()[method](path).set('Authorization', await adminAuth()).send(body);

describe('GET /api/admin/events/:id/summary', () => {
  it('reports sales, check-ins, badge counts, daily sales and promo usage for one event', async () => {
    const event = await createEvent({ price: 100 });
    const other = await createEvent({ code: 'OTHER' });
    await asAdmin('post', '/api/admin/promo-codes', { code: 'HALF', kind: 'percent', amount: 50 });
    const [a, b] = [await userAuth('a@test.com'), await userAuth('b@test.com')];
    const first = await book(event.id, a, 2);
    await book(event.id, b, 3, 'HALF');
    const cancelled = await book(event.id, b, 1);
    await api().post(`/api/bookings/${cancelled.id}/cancel`).set('Authorization', b);
    await book(other.id, a, 5);
    await asAdmin('post', '/api/admin/check-in', { ticketCode: first.ticketCode });

    const res = await asAdmin('get', `/api/admin/events/${event.id}/summary`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      event: { id: event.id },
      revenue: 350,
      ticketsSold: 5,
      checkedIn: 2,
      orders: 3,
      attendees: 2,
      promoUsage: [{ code: 'HALF', bookings: 1, discount: 150 }],
    });
    expect(res.body.dailySales).toEqual([{ day: expect.any(String), tickets: 5, revenue: 350 }]);
  });

  it('returns 404 for an unknown event', async () => {
    expect((await asAdmin('get', '/api/admin/events/999/summary')).status).toBe(404);
  });
});

describe('GET /api/admin/events/:id/orders', () => {
  it('lists orders with attendee details, filtered by status and search text', async () => {
    const event = await createEvent();
    const reg = await api().post('/api/auth/register').send({ name: 'Zoe Fan', email: 'zoe@test.com', password: 'secret123' });
    const zoe = `Bearer ${reg.body.token}`;
    const other = await userAuth('other@test.com');
    await book(event.id, zoe, 2);
    const cancelled = await book(event.id, other, 1);
    await api().post(`/api/bookings/${cancelled.id}/cancel`).set('Authorization', other);

    const all = await asAdmin('get', `/api/admin/events/${event.id}/orders`);
    expect(all.body).toHaveLength(2);
    expect(all.body[0]).toMatchObject({ attendee: { name: expect.any(String), email: expect.any(String) } });

    const confirmed = await asAdmin('get', `/api/admin/events/${event.id}/orders?status=confirmed`);
    expect(confirmed.body.map((o: { attendee: { email: string } }) => o.attendee.email)).toEqual(['zoe@test.com']);

    const search = await asAdmin('get', `/api/admin/events/${event.id}/orders?q=zoe`);
    expect(search.body).toHaveLength(1);
  });
});

describe('POST /api/admin/bookings/:id/cancel', () => {
  it('lets an admin cancel any booking and releases its seats', async () => {
    const event = await createEvent({ seatsAvailable: 10 });
    const booking = await book(event.id, await userAuth(), 4);

    const res = await asAdmin('post', `/api/admin/bookings/${booking.id}/cancel`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('cancelled');
    const after = await api().get(`/api/events/${event.id}`).set('Authorization', await adminAuth());
    expect(after.body.seatsAvailable).toBe(10);
  });

  it('cannot cancel twice', async () => {
    const event = await createEvent();
    const booking = await book(event.id, await userAuth(), 1);
    await asAdmin('post', `/api/admin/bookings/${booking.id}/cancel`);

    expect((await asAdmin('post', `/api/admin/bookings/${booking.id}/cancel`)).status).toBe(400);
  });
});

describe('event announcements', () => {
  it('lets admins post messages that any logged-in user can read, newest first', async () => {
    const event = await createEvent();
    await asAdmin('post', `/api/admin/events/${event.id}/messages`, { body: 'Doors open at 6pm' });
    const res2 = await asAdmin('post', `/api/admin/events/${event.id}/messages`, { body: 'Parking is full, take the metro' });
    expect(res2.status).toBe(201);

    const res = await api().get(`/api/events/${event.id}/messages`).set('Authorization', await userAuth());

    expect(res.body.map((m: { body: string }) => m.body)).toEqual(['Parking is full, take the metro', 'Doors open at 6pm']);
  });

  it('rejects an empty message and non-admins', async () => {
    const event = await createEvent();
    expect((await asAdmin('post', `/api/admin/events/${event.id}/messages`, { body: ' ' })).status).toBe(400);
    const res = await api().post(`/api/admin/events/${event.id}/messages`).set('Authorization', await userAuth()).send({ body: 'hi' });
    expect(res.status).toBe(403);
  });
});

describe('event branding', () => {
  it('stores an accent colour and tagline for the event page and ticket', async () => {
    const event = await createEvent();
    const res = await asAdmin('get', `/api/events/${event.id}`);
    expect(res.body).toMatchObject({ accentColor: null, tagline: '' });

    const updated = await api().put(`/api/events/${event.id}`).set('Authorization', await adminAuth())
      .send({ accentColor: '#ff3366', tagline: 'Loud and proud' });
    expect(updated.body).toMatchObject({ accentColor: '#ff3366', tagline: 'Loud and proud' });
  });

  it('rejects a colour that is not a hex code', async () => {
    const event = await createEvent();
    const res = await api().put(`/api/events/${event.id}`).set('Authorization', await adminAuth()).send({ accentColor: 'red' });
    expect(res.status).toBe(400);
  });
});
