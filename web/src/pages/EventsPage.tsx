import { useEffect, useState } from 'react';
import { api, CATEGORIES, Category, CATEGORY_STYLE, Event } from '../api';
import { useAuth } from '../auth';
import { BookDialog } from '../components/BookDialog';
import { EventCard } from '../components/EventCard';
import { EventForm } from '../components/EventForm';
import { Modal } from '../components/Modal';
import { NumberPrompt } from '../components/NumberPrompt';
import { useToast } from '../toast';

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

type Dialog = { kind: 'book' | 'edit' | 'seats' | 'copy'; event: Event } | { kind: 'create' } | null;

export function EventsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user!.role === 'admin';
  const [filters, setFilters] = useState(noFilters);
  const [showMore, setShowMore] = useState(false);
  const [events, setEvents] = useState<Event[] | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);

  const load = () => api<Event[]>(eventsPath(filters)).then(setEvents, (e) => toast(e.message, 'error'));
  useEffect(() => {
    const timer = setTimeout(load, 300); // debounce typing in the filters
    return () => clearTimeout(timer);
  }, [filters]);

  const done = (message: string) => {
    setDialog(null);
    toast(message);
    load();
  };

  const remove = async (event: Event) => {
    if (!confirm(`Delete "${event.name}"? Its bookings are deleted too.`)) return;
    await api(`/events/${event.id}`, 'DELETE').then(() => done('Event deleted'), (e) => toast(e.message, 'error'));
  };

  const set = (key: keyof Filters, value: string) => setFilters({ ...filters, [key]: value });
  const filter = (key: keyof Filters, label: string, type = 'text') => (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" type={type} value={filters[key]} onChange={(e) => set(key, e.target.value)} />
    </label>
  );

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-500 p-8 text-white md:p-10">
        <div className="relative z-10 max-w-xl space-y-4">
          <p className="text-sm font-medium text-white/80">Hi {user!.name.split(' ')[0]} 👋</p>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">What are you in the mood for?</h1>
          <div className="flex items-center gap-2 rounded-2xl bg-white p-1.5 shadow-lg">
            <span className="pl-3 text-slate-400">🔍</span>
            <input className="w-full bg-transparent py-2 text-slate-900 outline-none placeholder:text-slate-400"
              placeholder="Search events by name" value={filters.name} onChange={(e) => set('name', e.target.value)} />
          </div>
        </div>
        <span className="pointer-events-none absolute -right-6 -bottom-10 text-[10rem] opacity-20 select-none">🎟️</span>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        {['', ...CATEGORIES].map((c) => (
          <button key={c || 'all'} onClick={() => set('category', c)}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium capitalize transition ${
              filters.category === c ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface hover:border-accent'}`}>
            {c ? `${CATEGORY_STYLE[c as Category].emoji} ${c}` : '✨ All'}
          </button>
        ))}
        <button className="ml-auto text-sm font-medium text-accent" onClick={() => setShowMore(!showMore)}>
          {showMore ? 'Hide filters' : 'More filters'}
        </button>
        {isAdmin && <button className="btn-primary" onClick={() => setDialog({ kind: 'create' })}>+ New event</button>}
      </div>

      {showMore && (
        <section className="card grid grid-cols-2 gap-3 md:grid-cols-5">
          {filter('venue', 'Venue')}
          {filter('from', 'From', 'date')}
          {filter('to', 'To', 'date')}
          {filter('minPrice', 'Min price', 'number')}
          {filter('maxPrice', 'Max price', 'number')}
        </section>
      )}

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {events === null && Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-80" />)}
        {events?.map((event) => (
          <EventCard key={event.id} event={event} isAdmin={isAdmin}
            onBook={() => setDialog({ kind: 'book', event })}
            onEdit={() => setDialog({ kind: 'edit', event })}
            onAddSeats={() => setDialog({ kind: 'seats', event })}
            onDuplicate={() => setDialog({ kind: 'copy', event })}
            onDelete={() => remove(event)} />
        ))}
      </div>
      {events?.length === 0 && (
        <div className="py-16 text-center">
          <p className="text-5xl">🔭</p>
          <p className="mt-3 font-semibold">No events match your search</p>
          <button className="mt-2 text-sm text-accent" onClick={() => setFilters(noFilters)}>Clear filters</button>
        </div>
      )}

      {dialog?.kind === 'book' && <BookDialog event={dialog.event} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'seats' && (
        <Modal title={`Add seats · ${dialog.event.name}`} onClose={() => setDialog(null)}>
          <NumberPrompt label="Seats to add" submitLabel="Add seats"
            onSubmit={(seats) => api(`/events/${dialog.event.id}/add-seats`, 'POST', { seats }).then(() => done(`Added ${seats} seats`))} />
        </Modal>
      )}
      {(dialog?.kind === 'create' || dialog?.kind === 'edit' || dialog?.kind === 'copy') && (
        <Modal title={{ create: 'New event', edit: 'Edit event', copy: 'Duplicate event' }[dialog.kind]} onClose={() => setDialog(null)}>
          <EventForm event={dialog.kind === 'edit' ? dialog.event : undefined}
            copyOf={dialog.kind === 'copy' ? dialog.event : undefined}
            onSaved={() => done(dialog.kind === 'edit' ? 'Event updated' : 'Event created')} />
        </Modal>
      )}
    </div>
  );
}
