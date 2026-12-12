import { adminAuth, api, createEvent, resetDb, userAuth } from './helpers';

beforeEach(resetDb);

const addAffiliate = async (eventId: number, body: object) =>
  api().post(`/api/admin/events/${eventId}/affiliates`).set('Authorization', await adminAuth()).send(body);

const book = (eventId: number, auth: string, body: object) =>
  api().post(`/api/events/${eventId}/book`).set('Authorization', auth).send({ tickets: 1, ...body });

describe('affiliates', () => {
  it('creates an affiliate with an upper-cased code', async () => {
    const event = await createEvent();

    const res = await addAffiliate(event.id, { code: 'radio1', name: 'Radio One' });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: expect.any(Number), code: 'RADIO1', name: 'Radio One' });
  });

  it('rejects a missing name and a duplicate code', async () => {
    const event = await createEvent();
    expect((await addAffiliate(event.id, { code: 'X', name: '' })).status).toBe(400);

    await addAffiliate(event.id, { code: 'X', name: 'First' });
    expect((await addAffiliate(event.id, { code: 'x', name: 'Second' })).status).toBe(409);
  });

  it('credits bookings made with a ref and reports sales per affiliate', async () => {
    const event = await createEvent({ price: 10 });
    await addAffiliate(event.id, { code: 'RADIO1', name: 'Radio One' });
    await addAffiliate(event.id, { code: 'BLOG', name: 'Blog' });

    await book(event.id, await userAuth('a@test.com'), { tickets: 2, ref: 'radio1' });
    await book(event.id, await userAuth('b@test.com'), { tickets: 1, ref: 'RADIO1' });
    const unknown = await book(event.id, await userAuth('c@test.com'), { ref: 'NOPE' });
    expect(unknown.status).toBe(201);

    const res = await api().get(`/api/admin/events/${event.id}/affiliates`).set('Authorization', await adminAuth());

    expect(res.body).toEqual([
      expect.objectContaining({ code: 'BLOG', orders: 0, tickets: 0, revenue: 0 }),
      expect.objectContaining({ code: 'RADIO1', orders: 2, tickets: 3, revenue: 30 }),
    ]);
  });

  it('is admin only', async () => {
    const event = await createEvent();
    const res = await api().get(`/api/admin/events/${event.id}/affiliates`).set('Authorization', await userAuth());
    expect(res.status).toBe(403);
  });
});
