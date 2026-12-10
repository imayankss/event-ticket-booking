import { pool } from '../src/db';
import { adminAuth, api, createEvent, inDays, resetDb, userAuth } from './helpers';

beforeEach(resetDb);

const createPromo = async (body: Record<string, unknown>) =>
  api().post('/api/admin/promo-codes').set('Authorization', await adminAuth()).send(body);

const book = (eventId: number, auth: string, tickets: number, promoCode?: string) =>
  api().post(`/api/events/${eventId}/book`).set('Authorization', auth).send({ tickets, promoCode });

const seatsLeft = async (id: number) =>
  (await pool.query('SELECT seats_available FROM events WHERE id = $1', [id])).rows[0].seats_available;

describe('admin promo codes', () => {
  it('creates and lists promo codes, normalising the code to upper case', async () => {
    const res = await createPromo({ code: 'early20', kind: 'percent', amount: 20, maxUses: 100 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ code: 'EARLY20', kind: 'percent', amount: 20, maxUses: 100, uses: 0, expiresAt: null });

    const list = await api().get('/api/admin/promo-codes').set('Authorization', await adminAuth());
    expect(list.body.map((p: { code: string }) => p.code)).toEqual(['EARLY20']);
  });

  it('rejects a duplicate code', async () => {
    await createPromo({ code: 'SAVE', kind: 'fixed', amount: 50 });
    expect((await createPromo({ code: 'save', kind: 'fixed', amount: 10 })).status).toBe(409);
  });

  it.each([
    [{ code: 'X', kind: 'percent', amount: 120 }],
    [{ code: 'X', kind: 'bogus', amount: 10 }],
    [{ code: 'X', kind: 'fixed', amount: 0 }],
    [{ code: 'X', kind: 'fixed', amount: 10, maxUses: 0 }],
  ])('rejects invalid promo %o', async (body) => {
    expect((await createPromo(body)).status).toBe(400);
  });

  it('is admin only', async () => {
    const res = await api().post('/api/admin/promo-codes').set('Authorization', await userAuth()).send({ code: 'X', kind: 'fixed', amount: 5 });
    expect(res.status).toBe(403);
  });
});

describe('GET /api/promo-codes/:code', () => {
  it('previews a valid code for the booking dialog', async () => {
    await createPromo({ code: 'EARLY20', kind: 'percent', amount: 20 });
    const res = await api().get('/api/promo-codes/early20').set('Authorization', await userAuth());

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ code: 'EARLY20', kind: 'percent', amount: 20 });
  });

  it('returns 404 for expired or unknown codes', async () => {
    await createPromo({ code: 'OLD', kind: 'fixed', amount: 10, expiresAt: inDays(-1) });
    const auth = await userAuth();

    expect((await api().get('/api/promo-codes/OLD').set('Authorization', auth)).status).toBe(404);
    expect((await api().get('/api/promo-codes/NOPE').set('Authorization', auth)).status).toBe(404);
  });
});

describe('booking with a promo code', () => {
  it('applies a percentage discount', async () => {
    await createPromo({ code: 'EARLY20', kind: 'percent', amount: 20 });
    const event = await createEvent({ price: 100 });

    const res = await book(event.id, await userAuth(), 2, 'early20');

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ totalPrice: 160, discount: 40, promoCode: 'EARLY20' });
  });

  it('applies a fixed discount but never below zero', async () => {
    await createPromo({ code: 'BIG', kind: 'fixed', amount: 500 });
    const event = await createEvent({ price: 100 });

    const res = await book(event.id, await userAuth(), 2, 'BIG');
    expect(res.body).toMatchObject({ totalPrice: 0, discount: 200 });
  });

  it.each([
    ['unknown', 'NOPE', {}],
    ['expired', 'OLD', { expiresAt: inDays(-1) }],
  ])('rejects an %s code without booking or taking seats', async (_case, code, extra) => {
    await createPromo({ code: 'OLD', kind: 'fixed', amount: 10, ...extra });
    const event = await createEvent({ seatsAvailable: 10 });

    const res = await book(event.id, await userAuth(), 2, code);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/promo code/i);
    expect(await seatsLeft(event.id)).toBe(10);
  });

  it('never lets a code be used more than its limit, even under contention', async () => {
    await createPromo({ code: 'FIRST2', kind: 'percent', amount: 50, maxUses: 2 });
    const event = await createEvent({ seatsAvailable: 100 });
    const buyers = await Promise.all(Array.from({ length: 5 }, (_, i) => userAuth(`p${i}@test.com`)));

    const results = await Promise.all(buyers.map((auth) => book(event.id, auth, 1, 'FIRST2')));

    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    expect(await seatsLeft(event.id)).toBe(98);
  });

  it('books at full price when no code is given', async () => {
    const event = await createEvent({ price: 100 });
    const res = await book(event.id, await userAuth(), 1);
    expect(res.body).toMatchObject({ totalPrice: 100, discount: 0, promoCode: null });
  });
});
