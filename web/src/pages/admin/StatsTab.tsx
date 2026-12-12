import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, Category, CATEGORY_STYLE, download, formatDate, formatPrice } from '../../api';
import { useToast } from '../../toast';

interface EventStats {
  id: number; code: string; name: string; category: Category; startsAt: string;
  seatsAvailable: number; ticketsSold: number; revenue: number; occupancy: number;
}
interface Stats {
  totals: { revenue: number; ticketsSold: number; bookings: number; upcomingEvents: number };
  events: EventStats[];
}

export function StatsTab() {
  const toast = useToast();
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    api<Stats>('/admin/stats').then(setStats, (e) => toast(e.message, 'error'));
  }, []);

  if (!stats) return <div className="skeleton h-64" />;
  const tiles = [
    ['Revenue', formatPrice(stats.totals.revenue)],
    ['Tickets sold', stats.totals.ticketsSold.toLocaleString()],
    ['Bookings', stats.totals.bookings.toLocaleString()],
    ['Upcoming events', stats.totals.upcomingEvents.toLocaleString()],
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div key={label} className="card">
            <p className="label">{label}</p>
            <p className="text-2xl font-bold">{value}</p>
          </div>
        ))}
      </div>

      <div className="card overflow-x-auto p-0">
        <h2 className="px-6 pt-5 font-semibold">Sales by event</h2>
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-muted uppercase">
            <tr>
              <th className="px-6 py-3 font-medium">Event</th>
              <th className="px-3 py-3 text-right font-medium">Sold</th>
              <th className="px-3 py-3 text-right font-medium">Revenue</th>
              <th className="w-48 px-3 py-3 font-medium">Occupancy</th>
              <th className="px-6 py-3" />
            </tr>
          </thead>
          <tbody>
            {stats.events.map((e) => (
              <tr key={e.id} className="border-t border-line">
                <td className="px-6 py-3">
                  <p className="font-medium">{CATEGORY_STYLE[e.category].emoji} {e.name}</p>
                  <p className="text-xs text-muted">{e.code} · {formatDate(e.startsAt)}</p>
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{e.ticketsSold}</td>
                <td className="px-3 py-3 text-right tabular-nums">{formatPrice(e.revenue)}</td>
                <td className="px-3 py-3" title={`${e.ticketsSold} sold, ${e.seatsAvailable} left`}>
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 rounded-full bg-line">
                      <div className="h-2 rounded-full bg-accent" style={{ width: `${e.occupancy}%` }} />
                    </div>
                    <span className="w-10 text-right text-xs tabular-nums">{e.occupancy}%</span>
                  </div>
                </td>
                <td className="px-6 py-3 text-right">
                  <button className="mr-4 text-xs font-semibold text-muted hover:text-ink"
                    onClick={() => download(`/admin/events/${e.id}/attendees.csv`, `${e.code}-attendees.csv`)}>⬇ CSV</button>
                  <Link to={`/admin/events/${e.id}`} className="text-xs font-semibold text-accent">Manage →</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
