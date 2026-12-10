import { useEffect, useState } from 'react';
import { api, Booking, formatDate, formatPrice, hasStarted } from '../api';

export function MyBookingsPage() {
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState('');

  const load = () => api<Booking[]>('/bookings/me').then(setBookings, (e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  const cancel = async (booking: Booking) => {
    if (!confirm(`Cancel ${booking.tickets} ticket(s) for "${booking.event.name}"?`)) return;
    await api(`/bookings/${booking.id}/cancel`, 'POST').catch((e) => setError(e.message));
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">My bookings</h1>
      {error && <p className="text-danger">{error}</p>}
      {bookings?.length === 0 && <p className="py-12 text-center text-muted">You haven't booked anything yet.</p>}

      <div className="space-y-3">
        {bookings?.map((b) => {
          const cancelled = b.status === 'cancelled';
          return (
            <article key={b.id} className={`card flex flex-wrap items-center gap-4 ${cancelled ? 'opacity-60' : ''}`}>
              <div className="min-w-48 flex-1">
                <h3 className="font-bold">{b.event.name}</h3>
                <p className="text-sm text-muted">{b.event.venue} · {formatDate(b.event.startsAt)}</p>
                <p className="text-xs text-muted">Booked {formatDate(b.bookedAt)}</p>
              </div>
              <div className="text-right">
                <p className="font-bold">{formatPrice(b.totalPrice)}</p>
                <p className="text-sm text-muted">{b.tickets} ticket{b.tickets > 1 && 's'}</p>
              </div>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${cancelled ? 'bg-danger/10 text-danger' : 'bg-ok/10 text-ok'}`}>{b.status}</span>
              {!cancelled && !hasStarted(b.event.startsAt) && (
                <button className="btn-danger" onClick={() => cancel(b)}>Cancel</button>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
