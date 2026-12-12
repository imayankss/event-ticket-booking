import { PoolClient } from 'pg';
import { HttpError } from './errors';

/** Explains why the conditional event seat update matched no row. Always throws. */
async function rejectBooking(db: PoolClient, eventId: number, tickets: number): Promise<never> {
  const { rows } = await db.query(
    `SELECT seats_available AS seats, max_per_order AS "maxPerOrder", starts_at <= now() AS started
     FROM events WHERE id = $1`,
    [eventId],
  );
  const event = rows[0];
  if (!event) throw new HttpError(404, 'Event not found');
  if (event.started) throw new HttpError(400, 'This event has already started');
  if (tickets > event.maxPerOrder) {
    throw new HttpError(400, `You can book at most ${event.maxPerOrder} tickets for this event`);
  }
  if (event.seats === 0) throw new HttpError(400, 'This event is sold out');
  throw new HttpError(400, `Only ${event.seats} seats are available, you asked for ${tickets}`);
}

/**
 * Takes `tickets` seats from the event (and from its ticket type, if it has tiers) inside a transaction
 * and returns the unit price to charge. Each step is one conditional UPDATE, so Postgres row locks queue
 * simultaneous buyers and nobody can oversell. Locks are always taken event first, then tier.
 */
export async function reserveSeats(db: PoolClient, eventId: number, tickets: number, ticketTypeId?: number | null) {
  const { rows } = await db.query(
    `UPDATE events SET seats_available = seats_available - $2
     WHERE id = $1 AND seats_available >= $2 AND max_per_order >= $2 AND starts_at > now()
     RETURNING price, EXISTS (SELECT 1 FROM ticket_types WHERE event_id = $1) AS "hasTiers"`,
    [eventId, tickets],
  );
  if (!rows[0]) return rejectBooking(db, eventId, tickets);
  if (!rows[0].hasTiers) {
    if (ticketTypeId) throw new HttpError(400, 'This event has no ticket types');
    return { price: Number(rows[0].price), ticketTypeId: null };
  }
  if (!ticketTypeId) throw new HttpError(400, 'Choose a ticket type for this event');

  const tier = await db.query(
    `UPDATE ticket_types SET seats_available = seats_available - $3
     WHERE id = $1 AND event_id = $2 AND seats_available >= $3 RETURNING price`,
    [ticketTypeId, eventId, tickets],
  );
  if (!tier.rows[0]) {
    const found = await db.query('SELECT name, seats_available FROM ticket_types WHERE id = $1 AND event_id = $2', [ticketTypeId, eventId]);
    if (!found.rows[0]) throw new HttpError(400, 'That ticket type is not for this event');
    const { name, seats_available: left } = found.rows[0];
    throw new HttpError(400, left === 0 ? `${name} is sold out` : `Only ${left} ${name} seats are available`);
  }
  return { price: Number(tier.rows[0].price), ticketTypeId };
}

/** Puts a cancelled booking's seats back on the event and its ticket type. */
export async function releaseSeats(db: PoolClient, b: { event_id: number; ticket_type_id: number | null; tickets: number }) {
  await db.query('UPDATE events SET seats_available = seats_available + $2 WHERE id = $1', [b.event_id, b.tickets]);
  if (b.ticket_type_id) {
    await db.query('UPDATE ticket_types SET seats_available = seats_available + $2 WHERE id = $1', [b.ticket_type_id, b.tickets]);
  }
}
