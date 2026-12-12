import { adminAuth, api, createEvent, resetDb, userAuth } from './helpers';

beforeEach(resetDb);

const book = async (eventId: number, auth: string, tickets: number) =>
  (await api().post(`/api/events/${eventId}/book`).set('Authorization', auth).send({ tickets })).body;

describe('GET /api/admin/stats', () => {
  it('summarises revenue, tickets sold and occupancy, ignoring cancelled bookings', async () => {
    const rock = await createEvent({ code: 'ROCK', price: 100, seatsAvailable: 10 });
    const jazz = await createEvent({ code: 'JAZZ', price: 50, seatsAvailable: 20 });
    const user = await userAuth();
    await book(rock.id, user, 3);
    await book(jazz.id, user, 2);
    const cancelled = await book(jazz.id, user, 4);
    await api().post(`/api/bookings/${cancelled.id}/cancel`).set('Authorization', user);

    const res = await api().get('/api/admin/stats').set('Authorization', await adminAuth());

    expect(res.status).toBe(200);
    expect(res.body.totals).toEqual({ revenue: 400, ticketsSold: 5, bookings: 2, upcomingEvents: 2 });
    expect(res.body.events).toEqual([
      expect.objectContaining({ code: 'ROCK', revenue: 300, ticketsSold: 3, seatsAvailable: 7, occupancy: 30 }),
      expect.objectContaining({ code: 'JAZZ', revenue: 100, ticketsSold: 2, seatsAvailable: 18, occupancy: 10 }),
    ]);
  });

  it('is admin only', async () => {
    expect((await api().get('/api/admin/stats').set('Authorization', await userAuth())).status).toBe(403);
  });
});

describe('POST /api/admin/check-in', () => {
  const checkIn = async (ticketCode: string) =>
    api().post('/api/admin/check-in').set('Authorization', await adminAuth()).send({ ticketCode });

  it('checks a ticket in and returns who it belongs to', async () => {
    const event = await createEvent({ name: 'Rock Night' });
    const booking = await book(event.id, await userAuth('fan@test.com'), 2);

    const res = await checkIn(booking.ticketCode.toLowerCase());

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ticketCode: booking.ticketCode, tickets: 2, attendee: { email: 'fan@test.com' } });
    expect(res.body.checkedInAt).toEqual(expect.any(String));
  });

  it('refuses a second check-in of the same ticket', async () => {
    const event = await createEvent();
    const booking = await book(event.id, await userAuth(), 1);
    await checkIn(booking.ticketCode);

    const res = await checkIn(booking.ticketCode);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already checked in/i);
  });

  it('refuses a cancelled ticket', async () => {
    const event = await createEvent();
    const user = await userAuth();
    const booking = await book(event.id, user, 1);
    await api().post(`/api/bookings/${booking.id}/cancel`).set('Authorization', user);

    const res = await checkIn(booking.ticketCode);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/cancelled/i);
  });

  it('returns 404 for an unknown ticket', async () => {
    expect((await checkIn('ZZZZ-ZZZZ')).status).toBe(404);
  });

  it('is admin only', async () => {
    const res = await api().post('/api/admin/check-in').set('Authorization', await userAuth()).send({ ticketCode: 'X' });
    expect(res.status).toBe(403);
  });
});

describe('GET /api/admin/events/:id/attendees.csv', () => {
  it('exports confirmed and cancelled bookings as CSV', async () => {
    const event = await createEvent();
    const booking = await book(event.id, await userAuth('fan@test.com'), 2);

    const res = await api().get(`/api/admin/events/${event.id}/attendees.csv`).set('Authorization', await adminAuth());

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    const [header, row] = res.text.trim().split('\n');
    expect(header).toBe('name,email,tickets,total_price,ticket_code,status,checked_in_at,booked_at');
    expect(row).toContain(`User,fan@test.com,2,100,${booking.ticketCode},confirmed,`);
  });

  it('escapes commas and quotes in names', async () => {
    const event = await createEvent();
    const reg = await api().post('/api/auth/register').send({ name: 'Doe, "JD"', email: 'jd@test.com', password: 'secret123' });
    await book(event.id, `Bearer ${reg.body.token}`, 1);

    const res = await api().get(`/api/admin/events/${event.id}/attendees.csv`).set('Authorization', await adminAuth());
    expect(res.text).toContain('"Doe, ""JD""",jd@test.com');
  });
});

describe('event-scoped check-in lists', () => {
  it('refuses a ticket for a different event when the list is scoped', async () => {
    const [rock, jazz] = [await createEvent({ code: 'ROCK' }), await createEvent({ code: 'JAZZ' })];
    const booking = await book(rock.id, await userAuth(), 1);

    const res = await api().post('/api/admin/check-in').set('Authorization', await adminAuth())
      .send({ ticketCode: booking.ticketCode, eventId: jazz.id });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/different event/i);

    const ok = await api().post('/api/admin/check-in').set('Authorization', await adminAuth())
      .send({ ticketCode: booking.ticketCode, eventId: rock.id });
    expect(ok.status).toBe(200);
  });
});
