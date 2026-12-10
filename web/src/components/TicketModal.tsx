import { QRCodeSVG } from 'qrcode.react';
import { Booking, formatDate, formatPrice } from '../api';
import { Modal } from './Modal';

/** A printable e-ticket; the QR encodes the ticket code that staff scan at the door. */
export function TicketModal({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  return (
    <Modal title="Your ticket" onClose={onClose}>
      <div className="overflow-hidden rounded-2xl border border-line">
        <div className="bg-gradient-to-br from-indigo-600 to-fuchsia-500 p-5 text-white">
          <p className="text-xs tracking-widest text-white/70 uppercase">ticketly · {booking.event.category}</p>
          <p className="text-xl font-bold">{booking.event.name}</p>
          <p className="text-sm text-white/80">{formatDate(booking.event.startsAt)}</p>
          <p className="text-sm text-white/80">{booking.event.venue}</p>
        </div>
        <div className="flex items-center gap-5 border-t-2 border-dashed border-line bg-white p-5 text-slate-900">
          <QRCodeSVG value={booking.ticketCode} size={112} />
          <div className="space-y-1 text-sm">
            <p className="text-xs text-slate-500 uppercase">Ticket code</p>
            <p className="font-mono text-lg font-bold">{booking.ticketCode}</p>
            <p>{booking.tickets} × admit · {formatPrice(booking.totalPrice)}</p>
            {booking.checkedInAt && <p className="text-xs font-semibold text-green-600">Checked in {formatDate(booking.checkedInAt)}</p>}
          </div>
        </div>
      </div>
      <button className="btn-primary no-print mt-4 w-full" onClick={() => print()}>Print / save as PDF</button>
    </Modal>
  );
}
