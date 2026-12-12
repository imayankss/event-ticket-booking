import { adminAuth, api, createEvent, inDays, resetDb, userAuth } from './helpers';

beforeEach(resetDb);

const addItem = async (eventId: number, body: object) =>
  api().post(`/api/admin/events/${eventId}/schedule`).set('Authorization', await adminAuth()).send(body);

describe('lineup and schedule', () => {
  it('lists schedule items in time order', async () => {
    const event = await createEvent();
    const late = inDays(5);
    const early = new Date(new Date(late).getTime() - 3600_000).toISOString();
    await addItem(event.id, { title: 'Headliner', speaker: 'The Band', startsAt: late });
    await addItem(event.id, { title: 'Doors open', startsAt: early });

    const res = await api().get(`/api/events/${event.id}/schedule`).set('Authorization', await userAuth());

    expect(res.body.map((i: { title: string }) => i.title)).toEqual(['Doors open', 'Headliner']);
    expect(res.body[1]).toEqual({ id: expect.any(Number), title: 'Headliner', speaker: 'The Band', startsAt: late });
    expect(res.body[0].speaker).toBe('');
  });

  it('validates title and time', async () => {
    const event = await createEvent();
    expect((await addItem(event.id, { title: '', startsAt: inDays(1) })).status).toBe(400);
    expect((await addItem(event.id, { title: 'Talk', startsAt: 'soon' })).status).toBe(400);
  });

  it('lets admins delete an item, and only admins edit', async () => {
    const event = await createEvent();
    const item = (await addItem(event.id, { title: 'Talk', startsAt: inDays(1) })).body;

    const user = await userAuth();
    const asUser = await api().post(`/api/admin/events/${event.id}/schedule`).set('Authorization', user)
      .send({ title: 'X', startsAt: inDays(1) });
    expect(asUser.status).toBe(403);

    expect((await api().delete(`/api/admin/schedule/${item.id}`).set('Authorization', await adminAuth())).status).toBe(204);
    expect((await api().get(`/api/events/${event.id}/schedule`).set('Authorization', user)).body).toEqual([]);
  });
});
