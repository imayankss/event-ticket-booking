import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, Event, formatPrice } from '../api';
import { useToast } from '../toast';
import { Modal } from './Modal';
import { NumberPrompt } from './NumberPrompt';

interface Promo { code: string; kind: 'percent' | 'fixed'; amount: number }

/** Mirrors the server's discount rule so the user sees the final total before confirming. */
const discountFor = (promo: Promo | null, subtotal: number) =>
  !promo ? 0 : Math.min(subtotal, promo.kind === 'percent' ? (subtotal * promo.amount) / 100 : promo.amount);

/** Picks a ticket count (and optional promo) and books. One Idempotency-Key per dialog, so double clicks book once. */
export function BookDialog({ event, onClose }: { event: Event; onClose: () => void }) {
  const [key] = useState(() => crypto.randomUUID());
  const [code, setCode] = useState('');
  const [promo, setPromo] = useState<Promo | null>(null);
  const [promoError, setPromoError] = useState('');
  const navigate = useNavigate();
  const toast = useToast();
  const max = Math.min(event.seatsAvailable, event.maxPerOrder);

  const applyPromo = async () => {
    setPromoError('');
    try {
      setPromo(await api<Promo>(`/promo-codes/${encodeURIComponent(code.trim())}`));
    } catch (err) {
      setPromo(null);
      setPromoError((err as Error).message);
    }
  };

  const summary = (tickets: number) => {
    const subtotal = tickets * event.price;
    const discount = discountFor(promo, subtotal);
    return (
      <div className="space-y-3">
        <div className="flex gap-2">
          <input className="input font-mono uppercase" placeholder="Promo code" value={code}
            onChange={(e) => setCode(e.target.value)} />
          <button type="button" className="btn-ghost" onClick={applyPromo} disabled={!code.trim()}>Apply</button>
        </div>
        {promoError && <p className="text-xs text-danger">{promoError}</p>}
        <div className="space-y-1 rounded-xl bg-bg p-3 text-sm">
          <p className="flex justify-between text-muted"><span>{tickets} × {formatPrice(event.price)}</span><span>{formatPrice(subtotal)}</span></p>
          {promo && <p className="flex justify-between text-ok"><span>Promo {promo.code}</span><span>−{formatPrice(discount)}</span></p>}
          <p className="flex justify-between font-bold"><span>Total</span><span>{formatPrice(subtotal - discount)}</span></p>
        </div>
      </div>
    );
  };

  return (
    <Modal title={`Book · ${event.name}`} onClose={onClose}>
      <NumberPrompt label={`Tickets (max ${max})`} max={max} submitLabel="Confirm booking" summary={summary}
        onSubmit={async (tickets) => {
          await api(`/events/${event.id}/book`, 'POST', { tickets, promoCode: promo?.code }, { 'Idempotency-Key': key });
          toast(`Booked ${tickets} ticket${tickets > 1 ? 's' : ''} for ${event.name} 🎉`);
          navigate('/bookings');
        }} />
    </Modal>
  );
}
