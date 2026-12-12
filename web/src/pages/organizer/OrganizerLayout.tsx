import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useOutletContext, useParams } from 'react-router-dom';
import { api, EventSummary } from '../../api';

export interface OrganizerContext { summary: EventSummary; refresh: () => Promise<void> }
/** Per-event pages read the loaded summary (and refresh it after changes) from here. */
export const useOrganizer = () => useOutletContext<OrganizerContext>();

type Item = [path: string, icon: string, label: string, badge?: keyof EventSummary];
const SECTIONS: [string, Item[]][] = [
  ['Overview', [['', '📊', 'Dashboard'], ['reports', '📈', 'Reports']]],
  ['Setup & design', [['settings', '⚙️', 'Event settings'], ['homepage', '🎨', 'Homepage designer'], ['ticket-design', '🎟️', 'Ticket designer'], ['schedule', '🎶', 'Lineup & schedule']]],
  ['Ticketing & sales', [
    ['tickets', '🎫', 'Tickets & products'], ['orders', '🧾', 'Orders', 'orders'], ['promos', '🏷️', 'Promo codes'],
    ['questions', '📝', 'Registration questions'], ['affiliates', '🤝', 'Affiliates'],
  ]],
  ['Guest management', [
    ['attendees', '👥', 'Attendees', 'attendees'], ['check-in', '✅', 'Check-in list'],
    ['waitlist', '⏳', 'Waitlist'], ['messages', '📣', 'Messages'], ['capacity', '🪑', 'Capacity'],
  ]],
];

export function OrganizerLayout() {
  const { id } = useParams();
  const [summary, setSummary] = useState<EventSummary | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  const refresh = () => api<EventSummary>(`/admin/events/${id}/summary`).then(setSummary, (e) => setError(e.message));
  useEffect(() => {
    refresh();
  }, [id]);

  if (error) return <p className="py-16 text-center text-danger">{error}</p>;
  if (!summary) return <div className="skeleton h-96" />;

  const link = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${
      isActive ? 'bg-white/10 font-semibold text-white shadow-[inset_3px_0_0_var(--color-accent)]' : 'text-white/70 hover:bg-white/5 hover:text-white'}`;

  return (
    <div className="flex flex-col gap-6 md:flex-row">
      <button className="btn-ghost md:hidden" onClick={() => setOpen(!open)}>☰ {summary.event.name}</button>
      <aside className={`${open ? 'block' : 'hidden'} shrink-0 rounded-3xl bg-gradient-to-b from-indigo-950 to-violet-950 p-4 text-white md:sticky md:top-20 md:block md:h-fit md:w-64`}>
        <Link to="/admin" className="mb-1 flex items-center gap-2 px-2 text-sm text-white/60 hover:text-white">← Organizer</Link>
        <p className="mb-4 truncate px-2 text-lg font-bold">{summary.event.name}</p>
        {SECTIONS.map(([title, items]) => (
          <nav key={title} className="mb-4">
            <p className="mb-1 px-3 font-mono text-[10px] tracking-[0.2em] text-white/40 uppercase">{title}</p>
            {items.map(([path, icon, label, badge]) => (
              <NavLink key={path} to={path} end className={link} onClick={() => setOpen(false)}>
                <span>{icon}</span>
                <span className="flex-1">{label}</span>
                {badge && (
                  <span className="rounded-full bg-fuchsia-500 px-2 py-0.5 text-[11px] font-bold text-white">{summary[badge] as number}</span>
                )}
              </NavLink>
            ))}
          </nav>
        ))}
      </aside>
      <section className="min-w-0 flex-1">
        <Outlet context={{ summary, refresh } satisfies OrganizerContext} />
      </section>
    </div>
  );
}
