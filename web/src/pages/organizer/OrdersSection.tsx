import { useEffect, useState } from 'react';
import { api, download, formatDate, formatPrice, Order } from '../../api';
import { useToast } from '../../toast';
import { useOrganizer } from './OrganizerLayout';

/** Orders (all bookings) or Attendees (confirmed only, with check-in status) for one event. */
export function OrdersSection({ attendeesOnly = false }: { attendeesOnly?: boolean }) {
  const { summary, refresh } = useOrganizer();
  const toast = useToast();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState(attendeesOnly ? 'confirmed' : '');

  const load = () => {
    const params = new URLSearchParams({ ...(q && { q }), ...(status && { status }) });
    return api<Order[]>(`/admin/events/${summary.event.id}/orders?${params}`).then(setOrders, (e) => toast(e.message, 'error'));
  };
  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [q, status, summary.event.id]);

  const cancel = async (order: Order) => {
    if (!confirm(`Cancel ${order.attendee.name}'s ${order.tickets} ticket(s)? Seats go back on sale.`)) return;
    await api(`/admin/bookings/${order.id}/cancel`, 'POST').then(() => toast('Order cancelled'), (e) => toast(e.message, 'error'));
    load();
    refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">{attendeesOnly ? 'Attendees' : 'Orders'}</h1>
        {attendeesOnly && (
          <button className="btn-ghost" onClick={() => download(`/admin/events/${summary.event.id}/attendees.csv`, `${summary.event.code}-attendees.csv`)}>
            ⬇ Export CSV
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <input className="input max-w-xs" placeholder="Search name, email or ticket code" value={q} onChange={(e) => setQ(e.target.value)} />
        {!attendeesOnly && (
          <select className="input w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option value="confirmed">Confirmed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        )}
      </div>

      {orders === null && <div className="skeleton h-40" />}
      {orders?.length === 0 && <p className="py-12 text-center text-muted">No {attendeesOnly ? 'attendees' : 'orders'} found.</p>}

      {!!orders?.length && (
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs text-muted uppercase">
              <tr>
                <th className="px-6 py-3 font-medium">{attendeesOnly ? 'Attendee' : 'Customer'}</th>
                <th className="px-3 py-3 font-medium">Ticket</th>
                <th className="px-3 py-3 text-right font-medium">Qty</th>
                <th className="px-3 py-3 text-right font-medium">Paid</th>
                <th className="px-3 py-3 font-medium">{attendeesOnly ? 'Check-in' : 'Status'}</th>
                <th className="px-6 py-3" />
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-t border-line">
                  <td className="px-6 py-3">
                    <p className="font-medium">{o.attendee.name}</p>
                    <p className="text-xs text-muted">{o.attendee.email} · {formatDate(o.bookedAt)}</p>
                    {o.answers.map((a) => (
                      <p key={a.label} className="text-xs"><span className="text-muted">{a.label}:</span> {a.answer}</p>
                    ))}
                  </td>
                  <td className="px-3 py-3 font-mono text-xs">
                    {o.ticketCode}
                    {o.ticketType && <p className="font-sans text-[11px] text-accent">{o.ticketType.name}</p>}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{o.tickets}</td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {formatPrice(o.totalPrice)}
                    {o.promoCode && <p className="text-[11px] text-ok">{o.promoCode}</p>}
                  </td>
                  <td className="px-3 py-3">
                    {attendeesOnly ? (
                      o.checkedInAt ? <span className="text-ok">✅ {formatDate(o.checkedInAt)}</span> : <span className="text-muted">Not yet</span>
                    ) : (
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${o.status === 'cancelled' ? 'bg-danger/10 text-danger' : 'bg-ok/10 text-ok'}`}>{o.status}</span>
                    )}
                  </td>
                  <td className="px-6 py-3 text-right">
                    {o.status === 'confirmed' && !o.checkedInAt && (
                      <button className="text-xs font-semibold text-danger" onClick={() => cancel(o)}>Cancel</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
