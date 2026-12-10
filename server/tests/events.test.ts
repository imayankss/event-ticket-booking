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
