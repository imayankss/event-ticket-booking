import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { api, Booking, Event, formatDate, formatPrice, Message } from '../api';
import { Modal } from './Modal';

/** Ticket header colour: the organizer's accent colour if set, otherwise the brand gradient. */
export const accentBackground = (accent: string | null) =>
  accent ? { background: `linear-gradient(135deg, ${accent}, ${accent}cc 60%, #1e1b4b)` } : undefined;

type TicketEvent = Pick<Event, 'name' | 'category' | 'startsAt' | 'venue' | 'accentColor'>;
type TicketData = Pick<Booking, 'ticketCode' | 'tickets' | 'totalPrice' | 'checkedInAt'>;

/** The ticket itself, shared by My Bookings and the organizer's ticket designer preview. */
export function TicketCard({ event, ticket }: { event: TicketEvent; ticket: TicketData }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line">
      <div className="bg-gradient-to-br from-indigo-600 to-fuchsia-500 p-5 text-white" style={accentBackground(event.accentColor)}>
        <p className="text-xs tracking-widest text-white/70 uppercase">ticketly · {event.category}</p>
        <p className="text-xl font-bold">{event.name}</p>
        <p className="text-sm text-white/80">{formatDate(event.startsAt)}</p>
        <p className="text-sm text-white/80">{event.venue}</p>
      </div>
      <div className="flex items-center gap-5 border-t-2 border-dashed border-line bg-white p-5 text-slate-900">
        <QRCodeSVG value={ticket.ticketCode} size={112} />
        <div className="space-y-1 text-sm">
          <p className="text-xs text-slate-500 uppercase">Ticket code</p>
          <p className="font-mono text-lg font-bold">{ticket.ticketCode}</p>
          <p>{ticket.tickets} × admit · {formatPrice(ticket.totalPrice)}</p>
          {ticket.checkedInAt && <p className="text-xs font-semibold text-green-600">Checked in {formatDate(ticket.checkedInAt)}</p>}
        </div>
      </div>
    </div>
  );
}

/** A printable e-ticket plus the organizer's latest announcements; the QR encodes the ticket code. */
export function TicketModal({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  useEffect(() => {
    api<Message[]>(`/events/${booking.event.id}/messages`).then(setMessages, () => {});
  }, [booking.event.id]);

  return (
    <Modal title="Your ticket" onClose={onClose}>
      <TicketCard event={booking.event} ticket={booking} />
      {messages.slice(0, 3).map((m) => (
        <p key={m.id} className="no-print mt-3 rounded-xl bg-accent/10 p-3 text-sm">📣 {m.body}</p>
      ))}
      <button className="btn-primary no-print mt-4 w-full" onClick={() => print()}>Print / save as PDF</button>
    </Modal>
  );
}
