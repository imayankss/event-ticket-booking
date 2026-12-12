import { download, formatPrice, saveBlob } from '../../api';
import { useOrganizer } from './OrganizerLayout';

export function ReportsSection() {
  const { summary: s } = useOrganizer();

  const exportDaily = () => {
    const lines = ['day,tickets,revenue', ...s.dailySales.map((d) => `${d.day},${d.tickets},${d.revenue}`)];
    saveBlob(new Blob([lines.join('\n') + '\n'], { type: 'text/csv' }), `${s.event.code}-daily-sales.csv`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Reports</h1>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={exportDaily}>⬇ Daily sales CSV</button>
          <button className="btn-ghost" onClick={() => download(`/admin/events/${s.event.id}/attendees.csv`, `${s.event.code}-attendees.csv`)}>
            ⬇ Attendees CSV
          </button>
        </div>
      </div>

      <div className="card overflow-x-auto p-0">
        <h2 className="px-6 pt-5 font-semibold">Sales by day</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted uppercase">
            <tr><th className="px-6 py-3 font-medium">Day</th><th className="px-6 py-3 text-right font-medium">Tickets</th><th className="px-6 py-3 text-right font-medium">Revenue</th></tr>
          </thead>
          <tbody>
            {s.dailySales.map((d) => (
              <tr key={d.day} className="border-t border-line">
                <td className="px-6 py-3">{d.day}</td>
                <td className="px-6 py-3 text-right tabular-nums">{d.tickets}</td>
                <td className="px-6 py-3 text-right tabular-nums">{formatPrice(d.revenue)}</td>
              </tr>
            ))}
            <tr className="border-t border-line font-semibold">
              <td className="px-6 py-3">Total</td>
              <td className="px-6 py-3 text-right tabular-nums">{s.ticketsSold}</td>
              <td className="px-6 py-3 text-right tabular-nums">{formatPrice(s.revenue)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="card overflow-x-auto p-0">
        <h2 className="px-6 pt-5 font-semibold">Promo code usage</h2>
        {s.promoUsage.length === 0 ? (
          <p className="px-6 py-6 text-sm text-muted">No promo codes used for this event yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted uppercase">
              <tr><th className="px-6 py-3 font-medium">Code</th><th className="px-6 py-3 text-right font-medium">Bookings</th><th className="px-6 py-3 text-right font-medium">Discount given</th></tr>
            </thead>
            <tbody>
              {s.promoUsage.map((p) => (
                <tr key={p.code} className="border-t border-line">
                  <td className="px-6 py-3 font-mono">{p.code}</td>
                  <td className="px-6 py-3 text-right tabular-nums">{p.bookings}</td>
                  <td className="px-6 py-3 text-right tabular-nums">{formatPrice(p.discount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
