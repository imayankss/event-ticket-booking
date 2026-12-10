import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, CATEGORIES, Event, formatPrice } from '../api';
import { useAuth } from '../auth';
import { EventCard } from '../components/EventCard';
import { EventForm } from '../components/EventForm';
import { Modal } from '../components/Modal';
import { NumberPrompt } from '../components/NumberPrompt';

const noFilters = { name: '', venue: '', category: '', from: '', to: '', minPrice: '', maxPrice: '' };
type Filters = typeof noFilters;

/** Builds the API path: the cached full list when no filter is set, otherwise /events/search. */
const eventsPath = (f: Filters) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(f)) {
    if (!value) continue;
    params.set(key, key === 'from' || key === 'to' ? new Date(value).toISOString() : value);
  }
  return params.size ? `/events/search?${params}` : '/events';
};

type Dialog =
  | { kind: 'book'; event: Event; key: string } // one Idempotency-Key per booking attempt
  | { kind: 'edit' | 'seats'; event: Event }
  | { kind: 'create' }
  | null;

export function EventsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user!.role === 'admin';
  const [filters, setFilters] = useState(noFilters);
  const [events, setEvents] = useState<Event[]>([]);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);

  const load = () => api<Event[]>(eventsPath(filters)).then(setEvents, (e) => setError(e.message));
  useEffect(() => {
    const timer = setTimeout(load, 300); // debounce typing in the filters
    return () => clearTimeout(timer);
  }, [filters]);

  const done = () => {
    setDialog(null);
    load();
  };

  const remove = async (event: Event) => {
    if (!confirm(`Delete "${event.name}"? Its bookings are deleted too.`)) return;
    await api(`/events/${event.id}`, 'DELETE').catch((e) => setError(e.message));
    load();
  };

  const filter = (key: keyof Filters, label: string, type = 'text') => (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" type={type} value={filters[key]}
        onChange={(e) => setFilters({ ...filters, [key]: e.target.value })} />
    </label>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Upcoming events</h1>
          <p className="text-muted">Find something great and grab your seats.</p>
        </div>
        {isAdmin && <button className="btn-primary" onClick={() => setDialog({ kind: 'create' })}>+ New event</button>}
      </div>

      <section className="card grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
        {filter('name', 'Name')}
        {filter('venue', 'Venue')}
        <label className="block">
          <span className="label">Category</span>
          <select className="input capitalize" value={filters.category}
            onChange={(e) => setFilters({ ...filters, category: e.target.value })}>
            <option value="">All</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        {filter('from', 'From', 'date')}
        {filter('to', 'To', 'date')}
        {filter('minPrice', 'Min price', 'number')}
        {filter('maxPrice', 'Max price', 'number')}
      </section>

      {error && <p className="text-danger">{error}</p>}
      {events.length === 0 && <p className="py-12 text-center text-muted">No events match your search.</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {events.map((event) => (
          <EventCard key={event.id} event={event} isAdmin={isAdmin}
            onBook={() => setDialog({ kind: 'book', event, key: crypto.randomUUID() })}
            onEdit={() => setDialog({ kind: 'edit', event })}
            onAddSeats={() => setDialog({ kind: 'seats', event })}
            onDelete={() => remove(event)} />
        ))}
      </div>

      {dialog?.kind === 'book' && (
        <Modal title={`Book · ${dialog.event.name}`} onClose={() => setDialog(null)}>
          <NumberPrompt label="Tickets" max={dialog.event.seatsAvailable} submitLabel="Confirm booking"
            summary={(n) => <p className="text-sm text-muted">Total: <b className="text-ink">{formatPrice(n * dialog.event.price)}</b></p>}
            onSubmit={async (tickets) => {
              await api(`/events/${dialog.event.id}/book`, 'POST', { tickets }, { 'Idempotency-Key': dialog.key });
              navigate('/bookings');
            }} />
        </Modal>
      )}
      {dialog?.kind === 'seats' && (
        <Modal title={`Add seats · ${dialog.event.name}`} onClose={() => setDialog(null)}>
          <NumberPrompt label="Seats to add" submitLabel="Add seats"
            onSubmit={(seats) => api(`/events/${dialog.event.id}/add-seats`, 'POST', { seats }).then(done)} />
        </Modal>
      )}
      {(dialog?.kind === 'create' || dialog?.kind === 'edit') && (
        <Modal title={dialog.kind === 'edit' ? 'Edit event' : 'New event'} onClose={() => setDialog(null)}>
          <EventForm event={dialog.kind === 'edit' ? dialog.event : undefined} onSaved={done} />
        </Modal>
      )}
    </div>
  );
}
