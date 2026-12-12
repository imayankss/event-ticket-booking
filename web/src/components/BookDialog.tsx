import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, Event, formatPrice, Question, TicketType } from '../api';
import { useToast } from '../toast';
import { Modal } from './Modal';
import { NumberPrompt } from './NumberPrompt';

interface Promo { code: string; kind: 'percent' | 'fixed'; amount: number }

/** Mirrors the server's discount rule so the user sees the final total before confirming. */
const discountFor = (promo: Promo | null, subtotal: number) =>
  !promo ? 0 : Math.min(subtotal, promo.kind === 'percent' ? (subtotal * promo.amount) / 100 : promo.amount);

/** The affiliate code from the link the visitor arrived by, saved by the event page. */
export const refKey = (eventId: number) => `ref:${eventId}`;

/**
 * Picks a ticket type, count, promo and question answers, then books.
 * One Idempotency-Key per dialog, so double clicks book once.
 */
export function BookDialog({ event, onClose }: { event: Event; onClose: () => void }) {
  const [key] = useState(() => crypto.randomUUID());
  const [tiers, setTiers] = useState<TicketType[]>([]);
  const [tierId, setTierId] = useState<number>();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [code, setCode] = useState('');
  const [promo, setPromo] = useState<Promo | null>(null);
  const [promoError, setPromoError] = useState('');
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    api<TicketType[]>(`/events/${event.id}/ticket-types`).then((t) => {
      setTiers(t);
      setTierId(t.find((x) => x.seatsAvailable > 0)?.id);
    });
    api<Question[]>(`/events/${event.id}/questions`).then(setQuestions);
  }, [event.id]);

  const tier = tiers.find((t) => t.id === tierId);
  const price = tier?.price ?? event.price;
  const max = Math.min(event.seatsAvailable, event.maxPerOrder, tier?.seatsAvailable ?? Infinity);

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
    const subtotal = tickets * price;
    const discount = discountFor(promo, subtotal);
    return (
      <div className="space-y-3">
        {tiers.length > 0 && (
          <div className="grid gap-2">
            {tiers.map((t) => (
              <label key={t.id} className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 text-sm ${
                t.id === tierId ? 'border-accent bg-accent/10' : 'border-line'} ${t.seatsAvailable ? '' : 'opacity-50'}`}>
                <span className="flex items-center gap-2">
                  <input type="radio" name="tier" checked={t.id === tierId} disabled={!t.seatsAvailable}
                    onChange={() => setTierId(t.id)} />
                  <span className="font-medium">{t.name}</span>
                </span>
                <span>{t.seatsAvailable ? formatPrice(t.price) : 'Sold out'}</span>
              </label>
            ))}
          </div>
        )}
        {questions.map((q) => (
          <label key={q.id} className="block">
            <span className="label">{q.label}{q.required && ' *'}</span>
            <input className="input" required={q.required} value={answers[q.id] ?? ''}
              onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} />
          </label>
        ))}
        <div className="flex gap-2">
          <input className="input font-mono uppercase" placeholder="Promo code" value={code}
            onChange={(e) => setCode(e.target.value)} />
          <button type="button" className="btn-ghost" onClick={applyPromo} disabled={!code.trim()}>Apply</button>
        </div>
        {promoError && <p className="text-xs text-danger">{promoError}</p>}
        <div className="space-y-1 rounded-xl bg-bg p-3 text-sm">
          <p className="flex justify-between text-muted"><span>{tickets} × {formatPrice(price)}</span><span>{formatPrice(subtotal)}</span></p>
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
          const ref = sessionStorage.getItem(refKey(event.id)) ?? undefined;
          await api(`/events/${event.id}/book`, 'POST', { tickets, promoCode: promo?.code, ticketTypeId: tierId, answers, ref },
            { 'Idempotency-Key': key });
          toast(`Booked ${tickets} ticket${tickets > 1 ? 's' : ''} for ${event.name} 🎉`);
          navigate('/bookings');
        }} />
    </Modal>
  );
}
