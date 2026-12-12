import { CATEGORY_STYLE, Event } from '../api';
import { accentBackground } from './TicketModal';

/** The event's cover image, or its accent colour / category gradient when there isn't one. */
export function Cover({ event, className = '' }: { event: Pick<Event, 'imageUrl' | 'category' | 'name' | 'accentColor'>; className?: string }) {
  const style = CATEGORY_STYLE[event.category];
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br ${style.gradient} ${className}`} style={accentBackground(event.accentColor)}>
      {event.imageUrl ? (
        <img src={event.imageUrl} alt={event.name} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-5xl opacity-90">{style.emoji}</span>
      )}
    </div>
  );
}
