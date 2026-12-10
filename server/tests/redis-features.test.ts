import { pool } from '../src/db';
import { api, createEvent, resetDb, userAuth } from './helpers';

beforeEach(resetDb);

describe('login rate limiting', () => {
  const login = (password: string) =>
    api().post('/api/auth/login').send({ email: 'user@test.com', password });

  beforeEach(() => userAuth('user@test.com'));

  it('blocks an email after 5 failed attempts, even with the right password', async () => {
    for (let i = 0; i < 5; i++) expect((await login('wrong-pass')).status).toBe(401);

    const res = await login('secret123');
    expect(res.status).toBe(429);
    expect(res.body.error).toMatch(/too many/i);
  });

  it('does not count successful logins', async () => {
    for (let i = 0; i < 7; i++) expect((await login('secret123')).status).toBe(200);
  });
});

describe('upcoming events cache', () => {
  it('serves the list from cache instead of hitting the database again', async () => {
    const auth = await userAuth();
    await createEvent({ code: 'A' });
    await api().get('/api/events').set('Authorization', auth);

    // Written straight to the DB, so the API doesn't know to refresh the cache.
    await pool.query(`UPDATE events SET name = 'Changed behind the API'`);
    const res = await api().get('/api/events').set('Authorization', auth);

    expect(res.body[0].name).not.toBe('Changed behind the API');
  });

  it('refreshes after events or seats change through the API', async () => {
    const auth = await userAuth();
    const event = await createEvent({ code: 'A', seatsAvailable: 10 });
    await api().get('/api/events').set('Authorization', auth);

    await createEvent({ code: 'B' });
    await api().post(`/api/events/${event.id}/book`).set('Authorization', auth).send({ tickets: 2 });
    const res = await api().get('/api/events').set('Authorization', auth);

    expect(res.body.map((e: { code: string }) => e.code)).toEqual(['A', 'B']);
    expect(res.body[0].seatsAvailable).toBe(8);
  });
});
