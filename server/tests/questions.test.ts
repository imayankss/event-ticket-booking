import { adminAuth, api, createEvent, resetDb, userAuth } from './helpers';

beforeEach(resetDb);

const addQuestion = async (eventId: number, body: object) =>
  api().post(`/api/admin/events/${eventId}/questions`).set('Authorization', await adminAuth()).send(body);

const book = (eventId: number, auth: string, body: object) =>
  api().post(`/api/events/${eventId}/book`).set('Authorization', auth).send({ tickets: 1, ...body });

describe('registration questions', () => {
  it('lets admins add questions that attendees can list in order', async () => {
    const event = await createEvent();
    const q1 = (await addQuestion(event.id, { label: 'T-shirt size', required: true })).body;
    const q2 = (await addQuestion(event.id, { label: 'Dietary needs', required: false })).body;

    const res = await api().get(`/api/events/${event.id}/questions`).set('Authorization', await userAuth());

    expect(res.body).toEqual([
      { id: q1.id, label: 'T-shirt size', required: true },
      { id: q2.id, label: 'Dietary needs', required: false },
    ]);
  });

  it('rejects an empty label and lets admins delete a question', async () => {
    const event = await createEvent();
    expect((await addQuestion(event.id, { label: ' ', required: true })).status).toBe(400);

    const q = (await addQuestion(event.id, { label: 'Size', required: true })).body;
    expect((await api().delete(`/api/admin/questions/${q.id}`).set('Authorization', await adminAuth())).status).toBe(204);
    expect((await api().get(`/api/events/${event.id}/questions`).set('Authorization', await userAuth())).body).toEqual([]);
  });

  it('requires answers to required questions when booking', async () => {
    const event = await createEvent({ seatsAvailable: 10 });
    await addQuestion(event.id, { label: 'T-shirt size', required: true });

    const res = await book(event.id, await userAuth(), {});

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/please answer: t-shirt size/i);
  });

  it('stores answers and shows them to admins on orders', async () => {
    const event = await createEvent();
    const size = (await addQuestion(event.id, { label: 'T-shirt size', required: true })).body;
    const diet = (await addQuestion(event.id, { label: 'Dietary needs', required: false })).body;

    const res = await book(event.id, await userAuth(), { answers: { [size.id]: 'M', [diet.id]: '' } });
    expect(res.status).toBe(201);

    const orders = await api().get(`/api/admin/events/${event.id}/orders`).set('Authorization', await adminAuth());
    expect(orders.body[0].answers).toEqual([{ label: 'T-shirt size', answer: 'M' }]);
  });
});
