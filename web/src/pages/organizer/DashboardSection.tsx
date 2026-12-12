import { formatDate, formatPrice } from '../../api';
import { useOrganizer } from './OrganizerLayout';

const capacityOf = (s: { ticketsSold: number; event: { seatsAvailable: number } }) => s.ticketsSold + s.event.seatsAvailable;

export function DashboardSection() {
  const { summary: s } = useOrganizer();
  const checkInRate = s.ticketsSold ? Math.round((s.checkedIn / s.ticketsSold) * 100) : 0;
  const occupancy = Math.round((s.ticketsSold / (capacityOf(s) || 1)) * 100);
  const peak = Math.max(1, ...s.dailySales.map((d) => d.revenue));

  const tiles = [
    ['Revenue', formatPrice(s.revenue)],
    ['Tickets sold', `${s.ticketsSold} / ${capacityOf(s)}`],
    ['Orders', s.orders],
    ['Checked in', `${s.checkedIn} (${checkInRate}%)`],
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted">{formatDate(s.event.startsAt)} · {s.event.venue}</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div key={label} className="card">
            <p className="label">{label}</p>
            <p className="text-2xl font-bold tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      <div className="card space-y-2">
        <div className="flex justify-between text-sm"><span className="font-semibold">Occupancy</span><span className="tabular-nums">{occupancy}%</span></div>
        <div className="h-2.5 rounded-full bg-line"><div className="h-2.5 rounded-full bg-accent" style={{ width: `${occupancy}%` }} /></div>
        <div className="flex justify-between text-sm"><span className="font-semibold">Check-in progress</span><span className="tabular-nums">{checkInRate}%</span></div>
        <div className="h-2.5 rounded-full bg-line"><div className="h-2.5 rounded-full bg-ok" style={{ width: `${checkInRate}%` }} /></div>
      </div>

      <div className="card">
        <h2 className="font-semibold">Revenue per day</h2>
        {s.dailySales.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">No sales yet.</p>
        ) : (
          <div className="mt-4 flex h-48 items-end gap-2 border-b border-line">
            {s.dailySales.map((d) => (
              <div key={d.day} className="group relative flex h-full flex-1 flex-col justify-end" title={`${d.day}: ${formatPrice(d.revenue)}, ${d.tickets} tickets`}>
                <span className="pointer-events-none absolute -top-1 left-1/2 hidden -translate-x-1/2 -translate-y-full rounded-md bg-surface px-2 py-1 text-xs whitespace-nowrap shadow group-hover:block">
                  {formatPrice(d.revenue)} · {d.tickets} tickets
                </span>
                <div className="mx-auto w-full max-w-10 rounded-t bg-accent" style={{ height: `${(d.revenue / peak) * 100}%` }} />
              </div>
            ))}
          </div>
        )}
        <div className="mt-1 flex gap-2">
          {s.dailySales.map((d) => <span key={d.day} className="flex-1 text-center text-[10px] text-muted">{d.day.slice(5)}</span>)}
        </div>
      </div>
    </div>
  );
}
