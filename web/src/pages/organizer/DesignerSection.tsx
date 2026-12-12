import { useState } from 'react';
import { api, Event } from '../../api';
import { Cover } from '../../components/Cover';
import { TicketCard } from '../../components/TicketModal';
import { useToast } from '../../toast';
import { useOrganizer } from './OrganizerLayout';

const SWATCHES = ['#6366f1', '#a855f7', '#ec4899', '#f43f5e', '#f97316', '#eab308', '#10b981', '#06b6d4'];

/** Homepage and ticket designers share one form (accent, tagline, cover) with a live preview of each. */
export function DesignerSection({ preview }: { preview: 'homepage' | 'ticket' }) {
  const { summary, refresh } = useOrganizer();
  const toast = useToast();
  const [design, setDesign] = useState({
    accentColor: summary.event.accentColor,
    tagline: summary.event.tagline,
    imageUrl: summary.event.imageUrl,
  });
  const event: Event = { ...summary.event, ...design };

  const save = async () => {
    try {
      await api(`/events/${event.id}`, 'PUT', design);
      await refresh();
      toast('Design saved');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">{preview === 'homepage' ? 'Homepage designer' : 'Ticket designer'}</h1>
      <div className="grid gap-6 xl:grid-cols-[320px_1fr]">
        <div className="card h-fit space-y-4">
          <div>
            <span className="label">Accent colour</span>
            <div className="flex flex-wrap items-center gap-2">
              {SWATCHES.map((c) => (
                <button key={c} aria-label={c} onClick={() => setDesign({ ...design, accentColor: c })}
                  className={`h-8 w-8 rounded-full ring-offset-2 ring-offset-surface ${design.accentColor === c ? 'ring-2 ring-ink' : ''}`}
                  style={{ background: c }} />
              ))}
              <input type="color" className="h-8 w-10 cursor-pointer rounded bg-transparent" value={design.accentColor ?? '#6366f1'}
                onChange={(e) => setDesign({ ...design, accentColor: e.target.value })} />
              <button className="text-xs text-muted" onClick={() => setDesign({ ...design, accentColor: null })}>Reset</button>
            </div>
          </div>
          <label className="block">
            <span className="label">Tagline</span>
            <input className="input" maxLength={120} placeholder="One line that sells it" value={design.tagline}
              onChange={(e) => setDesign({ ...design, tagline: e.target.value })} />
          </label>
          <label className="block">
            <span className="label">Cover image URL</span>
            <input className="input" type="url" placeholder="https://…" value={design.imageUrl ?? ''}
              onChange={(e) => setDesign({ ...design, imageUrl: e.target.value || null })} />
          </label>
          <button className="btn-primary w-full" onClick={save}>Save design</button>
        </div>

        <div className="card">
          <p className="label mb-3">Live preview</p>
          {preview === 'homepage' ? (
            <div className="relative overflow-hidden rounded-2xl">
              <Cover event={event} className="h-64" />
              <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/70 to-transparent p-6 text-white">
                <span className="badge w-fit bg-white/20 text-white">{event.category}</span>
                <p className="mt-2 text-3xl font-bold">{event.name}</p>
                {event.tagline && <p className="text-white/85">{event.tagline}</p>}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-md">
              <TicketCard event={event} ticket={{ ticketCode: 'DEMO-1234', tickets: 2, totalPrice: event.price * 2, checkedInAt: null }} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
