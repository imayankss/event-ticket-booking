import { FormEvent, useState } from 'react';
import { api, CATEGORIES, Event } from '../api';

type Draft = Omit<Event, 'id'>;

const empty: Draft = {
  code: '', name: '', venue: '', category: 'concert', startsAt: '', price: 0, seatsAvailable: 0,
  description: '', imageUrl: null, maxPerOrder: 10, accentColor: null, tagline: '',
};

/** `datetime-local` inputs want local "YYYY-MM-DDTHH:mm" rather than UTC ISO strings. */
const toLocalInput = (iso: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** Admin form to add a new event, edit one, or create a copy of one (`copyOf`). */
export function EventForm({ event, copyOf, onSaved }: { event?: Event; copyOf?: Event; onSaved: () => void }) {
  const source = event ?? copyOf;
  const [draft, setDraft] = useState<Draft>(
    source
      ? { ...source, code: copyOf ? `${copyOf.code}-COPY` : source.code, startsAt: toLocalInput(source.startsAt) }
      : empty,
  );
  const [error, setError] = useState('');

  const set = (key: keyof Draft, value: string | number | null) => setDraft({ ...draft, [key]: value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = { ...draft, startsAt: new Date(draft.startsAt).toISOString() };
    if (event) delete (body as Partial<Draft>).seatsAvailable; // seats change via "+ Seats" or bookings
    try {
      await (event ? api(`/events/${event.id}`, 'PUT', body) : api('/events', 'POST', body));
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const text = (key: 'code' | 'name' | 'venue', label: string) => (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" required value={draft[key]} onChange={(e) => set(key, e.target.value)} />
    </label>
  );

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {text('code', 'Event code')}
        <label className="block">
          <span className="label">Category</span>
          <select className="input capitalize" value={draft.category} onChange={(e) => set('category', e.target.value)}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
      </div>
      {text('name', 'Name')}
      {text('venue', 'Venue')}
      <label className="block">
        <span className="label">Date &amp; time</span>
        <input className="input" type="datetime-local" required value={draft.startsAt}
          onChange={(e) => set('startsAt', e.target.value)} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">Ticket price</span>
          <input className="input" type="number" min={0} step="0.01" required value={draft.price}
            onChange={(e) => set('price', Number(e.target.value))} />
        </label>
        {!event && (
          <label className="block">
            <span className="label">Seats</span>
            <input className="input" type="number" min={0} step={1} required value={draft.seatsAvailable}
              onChange={(e) => set('seatsAvailable', Number(e.target.value))} />
          </label>
        )}
      </div>
      <label className="block">
        <span className="label">Max tickets per order</span>
        <input className="input" type="number" min={1} step={1} required value={draft.maxPerOrder}
          onChange={(e) => set('maxPerOrder', Number(e.target.value))} />
      </label>
      <label className="block">
        <span className="label">Cover image URL (optional)</span>
        <input className="input" type="url" placeholder="https://…" value={draft.imageUrl ?? ''}
          onChange={(e) => set('imageUrl', e.target.value || null)} />
      </label>
      <label className="block">
        <span className="label">Description</span>
        <textarea className="input min-h-20" value={draft.description} onChange={(e) => set('description', e.target.value)} />
      </label>
      {error && <p className="text-sm text-danger">{error}</p>}
      <button className="btn-primary w-full">{event ? 'Save changes' : 'Add event'}</button>
    </form>
  );
}
