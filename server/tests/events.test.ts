import { adminAuth, api, createEvent, eventInput, inDays, resetDb, userAuth } from './helpers';

beforeEach(resetDb);

describe('POST /api/events', () => {
  it('lets an admin add an event', async () => {
    const input = eventInput();
    const res = await api().post('/api/events').set('Authorization', await adminAuth()).send(input);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: expect.any(Number), ...input });
  });

  it('requires a valid token', async () => {
    expect((await api().post('/api/events').send(eventInput())).status).toBe(401);
    expect((await api().post('/api/events').set('Authorization', 'Bearer junk').send(eventInput())).status).toBe(401);
  });

  it('forbids normal users', async () => {
    const res = await api().post('/api/events').set('Authorization', await userAuth()).send(eventInput());
    expect(res.status).toBe(403);
  });

  it('rejects a duplicate event code', async () => {
    await createEvent();
    const res = await api().post('/api/events').set('Authorization', await adminAuth()).send(eventInput({ name: 'Other' }));

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/event code .* already exists/i);
  });

  it.each([
    [{ category: 'circus' }],
    [{ price: -1 }],
    [{ seatsAvailable: 1.5 }],
    [{ startsAt: 'tomorrow' }],
    [{ code: '' }],
  ])('rejects invalid input %o', async (override) => {
    const res = await api().post('/api/events').set('Authorization', await adminAuth()).send(eventInput(override));
    expect(res.status).toBe(400);
  });
});

describe('GET /api/events', () => {
  it('lists upcoming events in date order, hiding past ones', async () => {
    await createEvent({ code: 'LATE', startsAt: inDays(20) });
    await createEvent({ code: 'SOON', startsAt: inDays(2) });
    await createEvent({ code: 'PAST', startsAt: inDays(-2) });

    const res = await api().get('/api/events').set('Authorization', await userAuth());

    expect(res.status).toBe(200);
    expect(res.body.map((e: { code: string }) => e.code)).toEqual(['SOON', 'LATE']);
  });

  it('requires a token', async () => {
    expect((await api().get('/api/events')).status).toBe(401);
  });
});

describe('GET /api/events/search', () => {
  let auth: string;

  beforeEach(async () => {
    await createEvent({ code: 'ROCK', name: 'Rock Night', venue: 'Arena', category: 'concert', price: 50, startsAt: inDays(5) });
    await createEvent({ code: 'JS', name: 'JS Conf', venue: 'Expo Hall', category: 'conference', price: 200, startsAt: inDays(15) });
    await createEvent({ code: 'DERBY', name: 'City Derby', venue: 'Arena', category: 'sports', price: 80, startsAt: inDays(30) });
    auth = await userAuth();
  });

  const search = async (query: Record<string, string>) => {
    const res = await api().get('/api/events/search').query(query).set('Authorization', auth);
    expect(res.status).toBe(200);
    return res.body.map((e: { code: string }) => e.code);
  };

  it('matches part of the name, ignoring case', async () => {
    expect(await search({ name: 'night' })).toEqual(['ROCK']);
  });

  it('filters by venue and category', async () => {
    expect(await search({ venue: 'arena' })).toEqual(['ROCK', 'DERBY']);
    expect(await search({ category: 'conference' })).toEqual(['JS']);
  });

  it('filters by date range', async () => {
    expect(await search({ from: inDays(10), to: inDays(20) })).toEqual(['JS']);
  });

  it('filters by price range', async () => {
    expect(await search({ minPrice: '60', maxPrice: '150' })).toEqual(['DERBY']);
  });

  it('combines filters', async () => {
    expect(await search({ venue: 'arena', maxPrice: '60' })).toEqual(['ROCK']);
  });

  it('returns every upcoming event with no filters', async () => {
    expect(await search({})).toEqual(['ROCK', 'JS', 'DERBY']);
  });

  it('rejects an invalid price filter', async () => {
    const res = await api().get('/api/events/search').query({ minPrice: 'cheap' }).set('Authorization', auth);
    expect(res.status).toBe(400);
  });
});
