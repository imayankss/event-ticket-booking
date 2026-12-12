import { pool } from '../src/db';
import { adminAuth, api, createEvent, resetDb, userAuth } from './helpers';

beforeEach(resetDb);

const addTier = async (eventId: number, body: object) =>
  api().post(`/api/admin/events/${eventId}/ticket-types`).set('Authorization', await adminAuth()).send(body);

const book = (eventId: number, auth: string, body: object) =>
  api().post(`/api/events/${eventId}/book`).set('Authorization', auth).send(body);

const tierSeats = async (id: number) =>
  (await pool.query('SELECT seats_available FROM ticket_types WHERE id = $1', [id])).rows[0].seats_available;
const eventSeats = async (id: number) =>
  (await pool.query('SELECT seats_available FROM events WHERE id = $1', [id])).rows[0].seats_available;

describe('ticket types (tiers)', () => {
  it('lets an admin add tiers that anyone logged in can list', async () => {
    const event = await createEvent();
    const res = await addTier(event.id, { name: 'VIP', price: 250, seats: 10 });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: expect.any(Number), name: 'VIP', price: 250, seatsAvailable: 10 });

    const list = await api().get(`/api/events/${event.id}/ticket-types`).set('Authorization', await userAuth());
    expect(list.body).toEqual([res.body]);
  });

  it('lets an admin change a tier price or seats', async () => {
    const event = await createEvent();
    const tier = (await addTier(event.id, { name: 'VIP', price: 250, seats: 10 })).body;
    const res = await api().put(`/api/admin/ticket-types/${tier.id}`).set('Authorization', await adminAuth()).send({ price: 300, seats: 15 });

    expect(res.body).toMatchObject({ price: 300, seatsAvailable: 15 });
  });

  it.each([[{ name: '', price: 10, seats: 5 }], [{ name: 'VIP', price: -1, seats: 5 }], [{ name: 'VIP', price: 10, seats: 0 }]])(
    'rejects an invalid tier %o',
    async (body) => {
      const event = await createEvent();
      expect((await addTier(event.id, body)).status).toBe(400);
    },
  );

  it('charges the tier price and takes seats from both the tier and the event', async () => {
    const event = await createEvent({ price: 50, seatsAvailable: 100 });
    const vip = (await addTier(event.id, { name: 'VIP', price: 250, seats: 10 })).body;

    const res = await book(event.id, await userAuth(), { tickets: 2, ticketTypeId: vip.id });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ totalPrice: 500, ticketType: { id: vip.id, name: 'VIP' } });
    expect(await tierSeats(vip.id)).toBe(8);
    expect(await eventSeats(event.id)).toBe(98);
  });

  it('requires a ticket type once an event has tiers', async () => {
    const event = await createEvent();
    await addTier(event.id, { name: 'VIP', price: 250, seats: 10 });

    const res = await book(event.id, await userAuth(), { tickets: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/choose a ticket type/i);
  });

  it("rejects another event's ticket type", async () => {
    const [a, b] = [await createEvent({ code: 'A' }), await createEvent({ code: 'B' })];
    const tierOfB = (await addTier(b.id, { name: 'VIP', price: 250, seats: 10 })).body;

    const res = await book(a.id, await userAuth(), { tickets: 1, ticketTypeId: tierOfB.id });
    expect(res.status).toBe(400);
  });

  it('rejects more tickets than the tier has, leaving seats untouched', async () => {
    const event = await createEvent({ seatsAvailable: 100 });
    const vip = (await addTier(event.id, { name: 'VIP', price: 250, seats: 2 })).body;

    const res = await book(event.id, await userAuth(), { tickets: 3, ticketTypeId: vip.id });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/only 2 VIP seats/i);
    expect(await tierSeats(vip.id)).toBe(2);
    expect(await eventSeats(event.id)).toBe(100);
  });

  it('returns tier seats on cancellation', async () => {
    const event = await createEvent({ seatsAvailable: 100 });
    const vip = (await addTier(event.id, { name: 'VIP', price: 250, seats: 10 })).body;
    const auth = await userAuth();
    const booking = (await book(event.id, auth, { tickets: 4, ticketTypeId: vip.id })).body;

    await api().post(`/api/bookings/${booking.id}/cancel`).set('Authorization', auth);

    expect(await tierSeats(vip.id)).toBe(10);
    expect(await eventSeats(event.id)).toBe(100);
  });

  it('never oversells a tier under contention', async () => {
    const event = await createEvent({ seatsAvailable: 100 });
    const vip = (await addTier(event.id, { name: 'VIP', price: 250, seats: 3 })).body;
    const buyers = await Promise.all(Array.from({ length: 10 }, (_, i) => userAuth(`t${i}@test.com`)));

    const results = await Promise.all(buyers.map((auth) => book(event.id, auth, { tickets: 1, ticketTypeId: vip.id })));

    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(await tierSeats(vip.id)).toBe(0);
    expect(await eventSeats(event.id)).toBe(97);
  });
});
