import { Link } from 'react-router-dom';
import { Event, formatDate, formatPrice, hasStarted } from '../api';
import { Cover } from './Cover';

interface Props {
  event: Event;
  isAdmin: boolean;
  onBook: () => void;
  onEdit: () => void;
  onAddSeats: () => void;
  onDuplicate?: () => void;
  onDelete: () => void;
}

export const isSellingFast = (e: Event) => e.seatsAvailable > 0 && e.seatsAvailable <= 20;

export function EventCard({ event, isAdmin, onBook, onEdit, onAddSeats, onDuplicate, onDelete }: Props) {
  const soldOut = event.seatsAvailable === 0;
  const started = hasStarted(event.startsAt);
  const date = new Date(event.startsAt);

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-accent/10">
      <Link to={`/events/${event.id}`} className="relative block overflow-hidden">
        <Cover event={event} className="h-40 transition duration-500 group-hover:scale-[1.03]" />
        <div className="absolute top-3 left-3 flex w-12 flex-col items-center rounded-xl bg-white/95 py-1.5 text-slate-900 shadow">
          <span className="text-[10px] font-semibold text-indigo-600 uppercase">{date.toLocaleString(undefined, { month: 'short' })}</span>
          <span className="text-xl leading-none font-bold">{date.getDate()}</span>
        </div>
        {isSellingFast(event) && (
          <span className="absolute top-3 right-3 rounded-full bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white shadow">
            🔥 Only {event.seatsAvailable} left
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-center gap-2">
          <span className="badge">{event.category}</span>
          <span className="truncate font-mono text-[11px] text-muted">{event.code}</span>
        </div>
        <Link to={`/events/${event.id}`} className="hover:text-accent">
          <h3 className="text-lg leading-snug font-semibold">{event.name}</h3>
        </Link>
        <p className="text-sm text-muted">{event.venue} · {formatDate(event.startsAt)}</p>

        <div className="mt-auto flex items-end justify-between pt-2">
          <div>
            <p className="text-xl font-bold">{event.price === 0 ? 'Free' : formatPrice(event.price)}</p>
            <p className={`text-xs ${soldOut ? 'text-danger' : 'text-muted'}`}>
              {soldOut ? 'Sold out' : `${event.seatsAvailable} seats left`}
            </p>
          </div>
          <button className="btn-primary" disabled={soldOut || started} onClick={onBook}>
            {started ? 'Started' : soldOut ? 'Sold out' : 'Book'}
          </button>
        </div>

        {isAdmin && (
          <div className={`grid gap-2 border-t border-line pt-3 ${onDuplicate ? 'grid-cols-4' : 'grid-cols-3'}`}>
            <button className="btn-ghost px-2" onClick={onEdit}>Edit</button>
            <button className="btn-ghost px-2" onClick={onAddSeats}>+ Seats</button>
            {onDuplicate && <button className="btn-ghost px-2" onClick={onDuplicate}>Copy</button>}
            <button className="btn-danger px-2" onClick={onDelete}>Delete</button>
          </div>
        )}
      </div>
    </article>
  );
}
