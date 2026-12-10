import { Event, formatDate, formatPrice, hasStarted } from '../api';

interface Props {
  event: Event;
  isAdmin: boolean;
  onBook: () => void;
  onEdit: () => void;
  onAddSeats: () => void;
  onDelete: () => void;
}

export function EventCard({ event, isAdmin, onBook, onEdit, onAddSeats, onDelete }: Props) {
  const soldOut = event.seatsAvailable === 0;
  const started = hasStarted(event.startsAt);
  const date = new Date(event.startsAt);

  return (
    <article className="card flex flex-col gap-4 transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-accent/5">
      <div className="flex items-start gap-4">
        <div className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-accent/5 py-2 text-accent">
          <span className="text-[11px] font-semibold uppercase">{date.toLocaleString(undefined, { month: 'short' })}</span>
          <span className="text-2xl leading-none font-bold">{date.getDate()}</span>
        </div>
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-2">
            <span className="badge">{event.category}</span>
            <span className="truncate font-mono text-[11px] text-muted">{event.code}</span>
          </div>
          <h3 className="text-lg leading-snug font-semibold">{event.name}</h3>
          <p className="text-sm text-muted">{event.venue}</p>
          <p className="text-sm text-muted">{formatDate(event.startsAt)}</p>
        </div>
      </div>
      <div className="mt-auto flex items-end justify-between">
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
        <div className="flex gap-2 border-t border-line pt-3">
          <button className="btn-ghost flex-1" onClick={onEdit}>Edit</button>
          <button className="btn-ghost flex-1" onClick={onAddSeats}>+ Seats</button>
          <button className="btn-danger flex-1" onClick={onDelete}>Delete</button>
        </div>
      )}
    </article>
  );
}
