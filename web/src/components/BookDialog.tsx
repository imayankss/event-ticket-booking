import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, Event, formatPrice } from '../api';
import { useToast } from '../toast';
import { Modal } from './Modal';
import { NumberPrompt } from './NumberPrompt';

/** Picks a ticket count and books it. One Idempotency-Key per dialog, so double clicks book once. */
export function BookDialog({ event, onClose }: { event: Event; onClose: () => void }) {
  const [key] = useState(() => crypto.randomUUID());
  const navigate = useNavigate();
  const toast = useToast();
  const max = Math.min(event.seatsAvailable, event.maxPerOrder);

  return (
    <Modal title={`Book · ${event.name}`} onClose={onClose}>
      <NumberPrompt label={`Tickets (max ${max})`} max={max} submitLabel="Confirm booking"
        summary={(n) => (
          <p className="text-sm text-muted">Total: <b className="text-ink">{formatPrice(n * event.price)}</b></p>
        )}
        onSubmit={async (tickets) => {
          await api(`/events/${event.id}/book`, 'POST', { tickets }, { 'Idempotency-Key': key });
          toast(`Booked ${tickets} ticket${tickets > 1 ? 's' : ''} for ${event.name} 🎉`);
          navigate('/bookings');
        }} />
    </Modal>
  );
}
