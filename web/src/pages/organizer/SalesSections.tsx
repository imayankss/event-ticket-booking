import { FormEvent, InputHTMLAttributes, ReactNode, useEffect, useState } from 'react';
import { Affiliate, api, formatDate, formatPrice, Question, ScheduleItem, TicketType, WaitlistEntry } from '../../api';
import { useToast } from '../../toast';
import { useOrganizer } from './OrganizerLayout';

const Title = ({ children, hint }: { children: string; hint: string }) => (
  <div className="mb-6">
    <h1 className="text-3xl font-bold tracking-tight">{children}</h1>
    <p className="text-sm text-muted">{hint}</p>
  </div>
);

/** Loads a list for the current event and reloads it after changes. */
function useList<T>(path: (eventId: number) => string) {
  const { summary } = useOrganizer();
  const [items, setItems] = useState<T[] | null>(null);
  const load = () => api<T[]>(path(summary.event.id)).then(setItems);
  useEffect(() => {
    load();
  }, [summary.event.id]);
  return { eventId: summary.event.id, items, load };
}

/** An inline "add" form: fields in a row, one submit button, API errors shown as toasts. */
function AddForm({ onSubmit, children, label }: { onSubmit: () => Promise<unknown>; children: ReactNode; label: string }) {
  const toast = useToast();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await onSubmit();
      toast(`${label} added`);
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };
  return (
    <form onSubmit={submit} className="card flex flex-wrap items-end gap-3">
      {children}
      <button className="btn-primary">Add</button>
    </form>
  );
}

const Field = ({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) => (
  <label className="min-w-32 flex-1">
    <span className="label">{label}</span>
    <input className="input" {...props} />
  </label>
);

export function TicketsSection() {
  const { refresh } = useOrganizer();
  const { eventId, items, load } = useList<TicketType>((id) => `/events/${id}/ticket-types`);
  const empty = { name: '', price: '', seats: '' };
  const [tier, setTier] = useState(empty);
  const toast = useToast();

  const addSeats = async (t: TicketType) => {
    const extra = Number(prompt(`Seats to add to ${t.name}?`, '10'));
    if (!extra) return;
    await api(`/admin/ticket-types/${t.id}`, 'PUT', { seats: t.seatsAvailable + extra }).catch((e) => toast(e.message, 'error'));
    load();
    refresh();
  };

  return (
    <div className="max-w-3xl space-y-4">
      <Title hint="Sell tiers like VIP and General, each with its own price and seat cap.">Tickets & products</Title>
      <AddForm label="Ticket type" onSubmit={async () => {
        await api(`/admin/events/${eventId}/ticket-types`, 'POST', { name: tier.name, price: Number(tier.price), seats: Number(tier.seats) });
        setTier(empty);
        await load();
        refresh();
      }}>
        <Field label="Name" value={tier.name} onChange={(e) => setTier({ ...tier, name: e.target.value })} placeholder="VIP" required />
        <Field label="Price (₹)" type="number" min={0} step="0.01" value={tier.price}
          onChange={(e) => setTier({ ...tier, price: e.target.value })} required />
        <Field label="Seats" type="number" min={1} value={tier.seats} onChange={(e) => setTier({ ...tier, seats: e.target.value })} required />
      </AddForm>
      {items?.length === 0 && <p className="py-8 text-center text-muted">No tiers yet. Everyone books at the event price.</p>}
      {items?.map((t) => (
        <div key={t.id} className="card flex items-center gap-4 py-4">
          <span className="text-2xl">🎟️</span>
          <div className="flex-1">
            <p className="font-semibold">{t.name}</p>
            <p className="text-sm text-muted">{t.seatsAvailable ? `${t.seatsAvailable} seats left` : 'Sold out'}</p>
          </div>
          <p className="font-bold">{formatPrice(t.price)}</p>
          <button className="btn-ghost" onClick={() => addSeats(t)}>+ Seats</button>
        </div>
      ))}
    </div>
  );
}

export function WaitlistSection() {
  const { items } = useList<WaitlistEntry>((id) => `/admin/events/${id}/waitlist`);
  const STATUS = { waiting: 'bg-accent/10 text-accent', confirmed: 'bg-ok/10 text-ok', left: 'bg-line text-muted' };
  return (
    <div className="space-y-4">
      <Title hint="When seats free up, waiting guests are booked automatically in order.">Waitlist</Title>
      {items?.length === 0 && <p className="py-8 text-center text-muted">Nobody is waiting.</p>}
      {!!items?.length && (
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs text-muted uppercase">
              <tr><th className="px-6 py-3">#</th><th className="px-3 py-3">Guest</th><th className="px-3 py-3 text-right">Tickets</th><th className="px-3 py-3">Joined</th><th className="px-6 py-3">Status</th></tr>
            </thead>
            <tbody>
              {items.map((w, i) => (
                <tr key={w.id} className="border-t border-line">
                  <td className="px-6 py-3 tabular-nums text-muted">{i + 1}</td>
                  <td className="px-3 py-3"><p className="font-medium">{w.user!.name}</p><p className="text-xs text-muted">{w.user!.email}</p></td>
                  <td className="px-3 py-3 text-right tabular-nums">{w.tickets}</td>
                  <td className="px-3 py-3 text-muted">{formatDate(w.joinedAt)}</td>
                  <td className="px-6 py-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS[w.status]}`}>{w.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function QuestionsSection() {
  const { eventId, items, load } = useList<Question>((id) => `/events/${id}/questions`);
  const [label, setLabel] = useState('');
  const [required, setRequired] = useState(true);
  const remove = (q: Question) => api(`/admin/questions/${q.id}`, 'DELETE').then(load);
  return (
    <div className="max-w-2xl space-y-4">
      <Title hint="Ask guests for details at checkout, like T-shirt size or dietary needs.">Registration questions</Title>
      <AddForm label="Question" onSubmit={async () => {
        await api(`/admin/events/${eventId}/questions`, 'POST', { label, required });
        setLabel('');
        await load();
      }}>
        <Field label="Question" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="T-shirt size" required />
        <label className="flex items-center gap-2 pb-2.5 text-sm">
          <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} /> Required
        </label>
      </AddForm>
      {items?.map((q) => (
        <div key={q.id} className="card flex items-center gap-3 py-4">
          <span className="flex-1 font-medium">{q.label}</span>
          {q.required && <span className="badge">Required</span>}
          <button className="text-xs font-semibold text-danger" onClick={() => remove(q)}>Delete</button>
        </div>
      ))}
    </div>
  );
}

export function AffiliatesSection() {
  const { eventId, items, load } = useList<Affiliate>((id) => `/admin/events/${id}/affiliates`);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const toast = useToast();
  const link = (a: Affiliate) => `${location.origin}/events/${eventId}?ref=${a.code}`;
  return (
    <div className="space-y-4">
      <Title hint="Give partners a tracked link and see the sales each one brings in.">Affiliates</Title>
      <AddForm label="Affiliate" onSubmit={async () => {
        await api(`/admin/events/${eventId}/affiliates`, 'POST', { code, name });
        setCode('');
        setName('');
        await load();
      }}>
        <Field label="Partner name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Radio One" required />
        <Field label="Code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="RADIO1" className="input font-mono uppercase" required />
      </AddForm>
      {items?.length === 0 && <p className="py-8 text-center text-muted">No affiliates yet.</p>}
      {!!items?.length && (
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-muted uppercase">
              <tr><th className="px-6 py-3">Partner</th><th className="px-3 py-3 text-right">Orders</th><th className="px-3 py-3 text-right">Tickets</th><th className="px-3 py-3 text-right">Revenue</th><th className="px-6 py-3" /></tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id} className="border-t border-line">
                  <td className="px-6 py-3"><p className="font-medium">{a.name}</p><p className="font-mono text-xs text-muted">{a.code}</p></td>
                  <td className="px-3 py-3 text-right tabular-nums">{a.orders}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{a.tickets}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{formatPrice(a.revenue)}</td>
                  <td className="px-6 py-3 text-right">
                    <button className="text-xs font-semibold text-accent"
                      onClick={() => navigator.clipboard.writeText(link(a)).then(() => toast('Link copied'))}>Copy link</button>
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

export function ScheduleSection() {
  const { eventId, items, load } = useList<ScheduleItem>((id) => `/events/${id}/schedule`);
  const [item, setItem] = useState({ title: '', speaker: '', startsAt: '' });
  const remove = (i: ScheduleItem) => api(`/admin/schedule/${i.id}`, 'DELETE').then(load);
  return (
    <div className="max-w-2xl space-y-4">
      <Title hint="Shown on the event page as a timeline.">Lineup & schedule</Title>
      <AddForm label="Schedule item" onSubmit={async () => {
        await api(`/admin/events/${eventId}/schedule`, 'POST', { ...item, startsAt: new Date(item.startsAt).toISOString() });
        setItem({ title: '', speaker: '', startsAt: '' });
        await load();
      }}>
        <Field label="Title" value={item.title} onChange={(e) => setItem({ ...item, title: e.target.value })} placeholder="Opening set" required />
        <Field label="Speaker / artist" value={item.speaker} onChange={(e) => setItem({ ...item, speaker: e.target.value })} />
        <Field label="Starts" type="datetime-local" value={item.startsAt} onChange={(e) => setItem({ ...item, startsAt: e.target.value })} required />
      </AddForm>
      {items?.length === 0 && <p className="py-8 text-center text-muted">No lineup yet.</p>}
      {items?.map((i) => (
        <div key={i.id} className="card flex items-center gap-4 py-4">
          <span className="w-36 font-mono text-xs text-muted">{formatDate(i.startsAt)}</span>
          <div className="flex-1"><p className="font-medium">{i.title}</p>{i.speaker && <p className="text-sm text-muted">{i.speaker}</p>}</div>
          <button className="text-xs font-semibold text-danger" onClick={() => remove(i)}>Delete</button>
        </div>
      ))}
    </div>
  );
}
