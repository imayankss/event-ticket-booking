import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, Event, formatDate, formatPrice, hasStarted, Message, ScheduleItem } from '../api';
import { BookDialog, refKey } from '../components/BookDialog';
import { Cover } from '../components/Cover';
import { isSellingFast } from '../components/EventCard';
import { Modal } from '../components/Modal';
import { NumberPrompt } from '../components/NumberPrompt';
import { useToast } from '../toast';

/** "3d 4h 12m" until the event starts, ticking every second. */
function useCountdown(iso: string | undefined) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (!iso) return '';
  const s = Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000));
  const parts = [[Math.floor(s / 86400), 'd'], [Math.floor(s / 3600) % 24, 'h'], [Math.floor(s / 60) % 60, 'm'], [s % 60, 's']];
  return parts.map(([n, unit]) => `${n}${unit}`).join(' ');
}

export function EventDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const [event, setEvent] = useState<Event | null>(null);
  const [error, setError] = useState('');
  const [booking, setBooking] = useState(false);
  const [joining, setJoining] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [params] = useSearchParams();
  const countdown = useCountdown(event?.startsAt);

  useEffect(() => {
    // Remember an affiliate link (?ref=CODE) so the booking is credited to that partner.
    const ref = params.get('ref');
    if (ref) sessionStorage.setItem(refKey(Number(id)), ref);
    api<Event>(`/events/${id}`).then(setEvent, (e) => setError(e.message));
    api<Message[]>(`/events/${id}/messages`).then(setMessages, () => {});
    api<ScheduleItem[]>(`/events/${id}/schedule`).then(setSchedule, () => {});
  }, [id]);

  const share = async () => {
    const url = location.href;
    if (navigator.share) return navigator.share({ title: event!.name, url }).catch(() => {});
    await navigator.clipboard.writeText(url);
    toast('Link copied to clipboard');
  };

  if (error) return <p className="py-16 text-center text-danger">{error}</p>;
  if (!event) return <div className="skeleton h-96" />;

  const soldOut = event.seatsAvailable === 0;
  const started = hasStarted(event.startsAt);
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.venue)}`;

  return (
    <div className="space-y-6">
      <Link to="/" className="text-sm text-muted hover:text-ink">← All events</Link>
      <div className="relative overflow-hidden rounded-3xl">
        <Cover event={event} className="h-64 md:h-80" />
        {event.tagline && (
          <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-6 text-lg font-medium text-white">{event.tagline}</p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <span className="badge">{event.category}</span>
            <span className="font-mono text-xs text-muted">{event.code}</span>
          </div>
          <h1 className="text-4xl font-bold tracking-tight">{event.name}</h1>
          <div className="space-y-1 text-muted">
            <p>🗓️ {formatDate(event.startsAt)}</p>
            <p>📍 {event.venue} · <a className="text-accent" href={mapUrl} target="_blank" rel="noreferrer">View map</a></p>
          </div>
          <p className="leading-relaxed whitespace-pre-line">{event.description || 'More details coming soon.'}</p>
          {schedule.length > 0 && (
            <div className="space-y-2 pt-2">
              <h2 className="font-semibold">🎶 Lineup & schedule</h2>
              <ol className="relative space-y-3 border-l-2 border-line pl-5">
                {schedule.map((item) => (
                  <li key={item.id} className="relative">
                    <span className="absolute top-1.5 -left-[27px] h-3 w-3 rounded-full bg-accent" />
                    <p className="font-mono text-xs text-muted">
                      {new Date(item.startsAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                    </p>
                    <p className="font-medium">{item.title}</p>
                    {item.speaker && <p className="text-sm text-muted">{item.speaker}</p>}
                  </li>
                ))}
              </ol>
            </div>
          )}
          {messages.length > 0 && (
            <div className="space-y-2 pt-2">
              <h2 className="font-semibold">📣 Updates from the organizer</h2>
              {messages.map((m) => (
                <div key={m.id} className="rounded-xl border border-line bg-surface p-3 text-sm">
                  <p className="whitespace-pre-line">{m.body}</p>
                  <p className="mt-1 text-xs text-muted">{formatDate(m.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <aside className="card h-fit space-y-4 lg:sticky lg:top-20">
          {!started && (
            <div className="rounded-xl bg-accent/10 p-3 text-center">
              <p className="text-xs font-semibold text-accent uppercase">Starts in</p>
              <p className="font-mono text-xl font-bold">{countdown}</p>
            </div>
          )}
          <p className="text-3xl font-bold">{event.price === 0 ? 'Free' : formatPrice(event.price)}</p>
          <p className={soldOut ? 'text-danger' : isSellingFast(event) ? 'font-semibold text-rose-500' : 'text-muted'}>
            {soldOut ? 'Sold out' : isSellingFast(event) ? `🔥 Selling fast: only ${event.seatsAvailable} left` : `${event.seatsAvailable} seats available`}
          </p>
          <p className="text-xs text-muted">Up to {event.maxPerOrder} tickets per order</p>
          {soldOut && !started ? (
            <button className="btn-primary w-full py-3" onClick={() => setJoining(true)}>Join waitlist</button>
          ) : (
            <button className="btn-primary w-full py-3" disabled={started} onClick={() => setBooking(true)}>
              {started ? 'Event has started' : 'Book tickets'}
            </button>
          )}
          <button className="btn-ghost w-full" onClick={share}>Share event</button>
        </aside>
      </div>

      {booking && <BookDialog event={event} onClose={() => setBooking(false)} />}
      {joining && (
        <Modal title={`Waitlist · ${event.name}`} onClose={() => setJoining(false)}>
          <p className="mb-3 text-sm text-muted">If seats free up, we book them for you automatically, first come first served.</p>
          <NumberPrompt label="Tickets wanted" max={event.maxPerOrder} submitLabel="Join waitlist"
            onSubmit={async (tickets) => {
              await api(`/events/${event.id}/waitlist`, 'POST', { tickets });
              setJoining(false);
              toast("You're on the waitlist. Check My bookings for your place.");
            }} />
        </Modal>
      )}
    </div>
  );
}
