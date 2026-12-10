import { api, resetDb } from './helpers';

beforeEach(resetDb);

it('reports the API is up', async () => {
  const res = await api().get('/api/health');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ ok: true });
});
