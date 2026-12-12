import { FormEvent, useEffect, useState } from 'react';
import { api, formatDate, Message } from '../../api';
import { EventForm } from '../../components/EventForm';
import { NumberPrompt } from '../../components/NumberPrompt';
import { useToast } from '../../toast';
import { CheckInTab } from '../admin/CheckInTab';
import { PromosTab } from '../admin/PromosTab';
import { useOrganizer } from './OrganizerLayout';

const Title = ({ children }: { children: string }) => <h1 className="mb-6 text-3xl font-bold tracking-tight">{children}</h1>;

export function SettingsSection() {
  const { summary, refresh } = useOrganizer();
  const toast = useToast();
  return (
    <div className="max-w-xl">
      <Title>Event settings</Title>
      <div className="card">
        <EventForm key={summary.event.id} event={summary.event} onSaved={() => refresh().then(() => toast('Event saved'))} />
      </div>
    </div>
  );
}

export function CapacitySection() {
  const { summary: s, refresh } = useOrganizer();
  const toast = useToast();
  const capacity = s.ticketsSold + s.event.seatsAvailable;
  const pct = Math.round((s.ticketsSold / (capacity || 1)) * 100);
  return (
    <div className="max-w-xl space-y-4">
      <Title>Capacity</Title>
      <div className="card space-y-3">
        <div className="flex justify-between text-sm"><span>{s.ticketsSold} sold</span><span>{s.event.seatsAvailable} available</span></div>
        <div className="h-3 rounded-full bg-line"><div className="h-3 rounded-full bg-accent" style={{ width: `${pct}%` }} /></div>
        <p className="text-sm text-muted">Total capacity {capacity} · up to {s.event.maxPerOrder} tickets per order (change it in Event settings)</p>
      </div>
      <div className="card">
        <NumberPrompt label="Add seats" submitLabel="Add seats"
          onSubmit={(seats) => api(`/events/${s.event.id}/add-seats`, 'POST', { seats }).then(refresh).then(() => toast(`Added ${seats} seats`))} />
      </div>
    </div>
  );
}

export function CheckInSection() {
  const { summary: s, refresh } = useOrganizer();
  return (
    <div className="space-y-4">
      <Title>Check-in list</Title>
      <div className="card mx-auto max-w-md text-center">
        <p className="label">Checked in</p>
        <p className="text-4xl font-bold tabular-nums">{s.checkedIn} <span className="text-xl text-muted">/ {s.ticketsSold}</span></p>
      </div>
      <CheckInTab eventId={s.event.id} onCheckedIn={refresh} />
    </div>
  );
}

export function PromosSection() {
  return (
    <div>
      <Title>Promo codes</Title>
      <PromosTab />
    </div>
  );
}

/** In-app announcements: attendees see them on the event page and their ticket. */
export function MessagesSection() {
  const { summary } = useOrganizer();
  const toast = useToast();
  const [messages, setMessages] = useState<Message[]>([]);
  const [body, setBody] = useState('');

  const load = () => api<Message[]>(`/events/${summary.event.id}/messages`).then(setMessages);
  useEffect(() => {
    load();
  }, [summary.event.id]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api(`/admin/events/${summary.event.id}/messages`, 'POST', { body });
      setBody('');
      toast('Announcement posted');
      load();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  return (
    <div className="max-w-2xl space-y-4">
      <Title>Messages</Title>
      <form onSubmit={send} className="card space-y-3">
        <textarea className="input min-h-24" placeholder="e.g. Doors open at 6 PM. Bring your QR ticket!" value={body}
          onChange={(e) => setBody(e.target.value)} />
        <button className="btn-primary" disabled={!body.trim()}>📣 Post to {summary.attendees} attendee{summary.attendees === 1 ? '' : 's'}</button>
      </form>
      {messages.map((m) => (
        <div key={m.id} className="card py-4">
          <p className="whitespace-pre-line">{m.body}</p>
          <p className="mt-1 text-xs text-muted">{formatDate(m.createdAt)}</p>
        </div>
      ))}
    </div>
  );
}
