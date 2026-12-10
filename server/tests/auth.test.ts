import { api, resetDb } from './helpers';

beforeEach(resetDb);

const alice = { name: 'Alice', email: 'alice@test.com', password: 'secret123' };

describe('POST /api/auth/register', () => {
  it('creates a user and returns a token', async () => {
    const res = await api().post('/api/auth/register').send(alice);

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toEqual({ id: expect.any(Number), name: 'Alice', email: 'alice@test.com', role: 'user' });
  });

  it('never stores or returns the plain password', async () => {
    const res = await api().post('/api/auth/register').send(alice);
    expect(JSON.stringify(res.body)).not.toContain('secret123');
  });

  it('rejects a duplicate email', async () => {
    await api().post('/api/auth/register').send(alice);
    const res = await api().post('/api/auth/register').send(alice);

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already registered/i);
  });

  it.each([
    [{ ...alice, email: 'not-an-email' }],
    [{ ...alice, password: '123' }],
    [{ ...alice, name: '' }],
  ])('rejects invalid input %o', async (body) => {
    const res = await api().post('/api/auth/register').send(body);
    expect(res.status).toBe(400);
  });

  it('cannot be used to create an admin', async () => {
    const res = await api().post('/api/auth/register').send({ ...alice, role: 'admin' });
    expect(res.body.user.role).toBe('user');
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(() => api().post('/api/auth/register').send(alice));

  it('returns a token for valid credentials', async () => {
    const res = await api().post('/api/auth/login').send({ email: 'ALICE@test.com', password: 'secret123' });

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user.email).toBe('alice@test.com');
  });

  it.each([
    ['wrong password', { email: 'alice@test.com', password: 'nope-nope' }],
    ['unknown email', { email: 'bob@test.com', password: 'secret123' }],
  ])('rejects %s', async (_case, body) => {
    const res = await api().post('/api/auth/login').send(body);

    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalid email or password/i);
  });

  it('lets the seeded admin log in with the admin role', async () => {
    const res = await api().post('/api/auth/login').send({ email: 'admin@test.com', password: 'admin-pass' });

    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('admin');
  });
});
