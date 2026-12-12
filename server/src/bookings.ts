import { Router } from 'express';
import { PoolClient } from 'pg';
import { z } from 'zod';
import { pool, withTransaction } from './db';
import { HttpError } from './errors';
import { invalidateEvents } from './events';
import { redeemPromo } from './promos';
import { parseId, positiveInt } from './validation';

const bookSchema = z.object({
  tickets: positiveInt('Tickets'),
  promoCode: z.string().trim().optional(),
});

/** A booking in the API's shape, with a summary of its event. */
const BOOKING_SELECT = `
  SELECT b.id, b.ticket_code AS "ticketCode", b.tickets, b.total_price::float8 AS "totalPrice",
    b.discount::float8 AS discount, b.promo_code AS "promoCode", b.status,
    b.booked_at AS "bookedAt", b.checked_in_at AS "checkedInAt",
    json_build_object('id', e.id, 'name', e.name, 'venue', e.venue,
      'category', e.category, 'startsAt', e.starts_at, 'accentColor', e.accent_color) AS event
  FROM bookings b JOIN events e ON e.id = b.event_id`;

export const findBooking = async (id: number) =>
  (await pool.query(`${BOOKING_SELECT} WHERE b.id = $1`, [id])).rows[0];

export const bookingsRouter = Router();

/** Explains why the conditional seat update matched no row. Always throws. */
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

bookingsRouter.post('/events/:id/book', async (req, res) => {
  const { tickets, promoCode } = bookSchema.parse(req.body);
  const eventId = parseId(req.params.id, 'Event');
  const userId = req.user!.id;
  const key = req.get('Idempotency-Key') ?? null;

  const findByKey = async (): Promise<number | undefined> =>
    (await pool.query('SELECT id FROM bookings WHERE user_id = $1 AND idempotency_key = $2', [userId, key]))
      .rows[0]?.id;

  let bookingId = key ? await findByKey() : undefined;
  if (!bookingId) {
    bookingId = await withTransaction(async (db) => {
      // One atomic check-and-decrement. Postgres locks the event row, so simultaneous buyers
      // queue here and each re-checks the seat count only after the previous one commits.
      const { rows } = await db.query(
        `UPDATE events SET seats_available = seats_available - $2
         WHERE id = $1 AND seats_available >= $2 AND max_per_order >= $2 AND starts_at > now()
         RETURNING price`,
        [eventId, tickets],
      );
      if (!rows[0]) return rejectBooking(db, eventId, tickets);

      // Price is snapshotted now; a failed promo throws and rolls the seats back too.
      const subtotal = Number(rows[0].price) * tickets;
      const promo = promoCode ? await redeemPromo(db, promoCode, subtotal) : { code: null, discount: 0 };
      const inserted = await db.query(
        `INSERT INTO bookings (user_id, event_id, tickets, total_price, discount, promo_code, idempotency_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [userId, eventId, tickets, subtotal - promo.discount, promo.discount, promo.code, key],
      );
      return inserted.rows[0].id;
    }).catch((err) => {
      // A concurrent request with the same key committed first; ours rolled back, so return theirs.
      if (err.code === '23505' && key) return findByKey();
      throw err;
    });
  }

  await invalidateEvents();
  res.status(201).json(await findBooking(bookingId!));
});

bookingsRouter.get('/bookings/me', async (req, res) => {
  const { rows } = await pool.query(
    `${BOOKING_SELECT} WHERE b.user_id = $1 ORDER BY b.booked_at DESC, b.id DESC`,
    [req.user!.id],
  );
  res.json(rows);
});

/**
 * Cancels a booking and returns its tickets to the event, all in one transaction.
 * Pass `ownerId` to restrict it to the user who booked; admins pass nothing.
 */
export async function cancelBooking(bookingId: number, ownerId?: number) {
  await withTransaction(async (db) => {
    const { rows } = await db.query(
      `SELECT b.user_id, b.status, b.event_id, b.tickets, e.starts_at <= now() AS started
       FROM bookings b JOIN events e ON e.id = b.event_id
       WHERE b.id = $1 FOR UPDATE OF b, e`,
      [bookingId],
    );
    const booking = rows[0];
    if (!booking) throw new HttpError(404, 'Booking not found');
    if (ownerId !== undefined && booking.user_id !== ownerId) {
      throw new HttpError(403, 'You can only cancel your own bookings');
    }
    if (booking.status === 'cancelled') throw new HttpError(400, 'This booking is already cancelled');
    if (booking.started) throw new HttpError(400, 'This event has already started');

    await db.query(`UPDATE bookings SET status = 'cancelled' WHERE id = $1`, [bookingId]);
    await db.query('UPDATE events SET seats_available = seats_available + $2 WHERE id = $1', [
      booking.event_id,
      booking.tickets,
    ]);
  });
  await invalidateEvents();
  return findBooking(bookingId);
}

bookingsRouter.post('/bookings/:id/cancel', async (req, res) => {
  res.json(await cancelBooking(parseId(req.params.id, 'Booking'), req.user!.id));
});
