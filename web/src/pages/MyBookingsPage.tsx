import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, Booking, CATEGORY_STYLE, formatDate, formatPrice, hasStarted, WaitlistEntry } from '../api';
import { TicketModal } from '../components/TicketModal';
import { useToast } from '../toast';

const isActive = (b: Booking) => b.status === 'confirmed' && !hasStarted(b.event.startsAt);

export function MyBookingsPage() {
  const toast = useToast();
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [ticket, setTicket] = useState<Booking | null>(null);

  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);

  const load = () => {
    api<WaitlistEntry[]>('/waitlist/me').then((w) => setWaitlist(w.filter((e) => e.status === 'waiting')));
    return api<Booking[]>('/bookings/me').then(setBookings, (e) => toast(e.message, 'error'));
  };

  const leave = async (entry: WaitlistEntry) => {
    await api(`/waitlist/${entry.id}`, 'DELETE').then(() => toast('Left the waitlist'), (e) => toast(e.message, 'error'));
    load();
  };
  useEffect(() => {
    load();
  }, []);

  const cancel = async (booking: Booking) => {
    if (!confirm(`Cancel ${booking.tickets} ticket(s) for "${booking.event.name}"?`)) return;
    await api(`/bookings/${booking.id}/cancel`, 'POST').then(
      () => toast('Booking cancelled, seats released'),
      (e) => toast(e.message, 'error'),
    );
    load();
  };

  const shown = bookings?.filter((b) => isActive(b) === (tab === 'upcoming'));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">My bookings</h1>
        <div className="flex rounded-xl border border-line bg-surface p-1">
          {(['upcoming', 'past'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium ${tab === t ? 'bg-accent text-accent-ink' : 'text-muted'}`}>
              {t === 'upcoming' ? 'Upcoming' : 'Past & cancelled'}
            </button>
          ))}
        </div>
      </div>

      {tab === 'upcoming' && waitlist.map((w) => (
        <div key={w.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-dashed border-accent/50 bg-accent/5 p-4">
          <span className="text-2xl">⏳</span>
          <div className="flex-1">
            <Link to={`/events/${w.event!.id}`} className="font-semibold hover:text-accent">{w.event!.name}</Link>
            <p className="text-sm text-muted">Waitlist · {w.tickets} ticket{w.tickets > 1 ? 's' : ''} · you're #{w.position} in line</p>
          </div>
          <button className="btn-ghost" onClick={() => leave(w)}>Leave</button>
        </div>
      ))}

      {bookings === null && <div className="skeleton h-28" />}
      {shown?.length === 0 && (
        <div className="py-16 text-center">
          <p className="text-5xl">🎫</p>
          <p className="mt-3 font-semibold">{tab === 'upcoming' ? 'No upcoming bookings' : 'Nothing here yet'}</p>
          {tab === 'upcoming' && <Link to="/" className="mt-2 inline-block text-sm text-accent">Browse events</Link>}
        </div>
      )}

      <div className="space-y-3">
        {shown?.map((b) => {
          const cancelled = b.status === 'cancelled';
          return (
            <article key={b.id} className={`flex overflow-hidden rounded-2xl border border-line bg-surface ${cancelled ? 'opacity-60' : ''}`}>
              <div className={`flex w-20 shrink-0 items-center justify-center bg-gradient-to-br text-3xl ${CATEGORY_STYLE[b.event.category].gradient}`}>
                {CATEGORY_STYLE[b.event.category].emoji}
              </div>
              <div className="flex flex-1 flex-wrap items-center gap-4 border-l-2 border-dashed border-line p-5">
                <div className="min-w-48 flex-1">
                  <Link to={`/events/${b.event.id}`} className="font-semibold hover:text-accent">{b.event.name}</Link>
                  <p className="text-sm text-muted">{b.event.venue} · {formatDate(b.event.startsAt)}</p>
                  <p className="font-mono text-xs text-muted">#{b.ticketCode} · booked {formatDate(b.bookedAt)}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold">{formatPrice(b.totalPrice)}</p>
                  <p className="text-sm text-muted">{b.tickets} {b.ticketType?.name ?? ''} ticket{b.tickets > 1 ? 's' : ''}</p>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${cancelled ? 'bg-danger/10 text-danger' : 'bg-ok/10 text-ok'}`}>
                  {b.status}
                </span>
                {!cancelled && <button className="btn-ghost" onClick={() => setTicket(b)}>View ticket</button>}
                {isActive(b) && <button className="btn-danger" onClick={() => cancel(b)}>Cancel</button>}
              </div>
            </article>
          );
        })}
      </div>

      {ticket && <TicketModal booking={ticket} onClose={() => setTicket(null)} />}
    </div>
  );
}
