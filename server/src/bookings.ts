import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from './db';
import { HttpError } from './errors';
import { invalidateEvents } from './events';
import { parseId, positiveInt } from './validation';

const bookSchema = z.object({ tickets: positiveInt('Tickets') });

/** A booking in the API's shape, with a summary of its event. */
const BOOKING_SELECT = `
  SELECT b.id, b.tickets, b.total_price::float8 AS "totalPrice", b.status, b.booked_at AS "bookedAt",
    json_build_object('id', e.id, 'name', e.name, 'venue', e.venue,
      'category', e.category, 'startsAt', e.starts_at) AS event
  FROM bookings b JOIN events e ON e.id = b.event_id`;

const findBooking = async (id: number) =>
  (await pool.query(`${BOOKING_SELECT} WHERE b.id = $1`, [id])).rows[0];

export const bookingsRouter = Router();

bookingsRouter.post('/events/:id/book', async (req, res) => {
  const { tickets } = bookSchema.parse(req.body);
  const eventId = parseId(req.params.id, 'Event');

  // Lock the event row so concurrent bookings can't both take the last seats.
  const bookingId = await withTransaction(async (db) => {
    const { rows } = await db.query(
      `SELECT price, seats_available AS seats, starts_at <= now() AS started
       FROM events WHERE id = $1 FOR UPDATE`,
      [eventId],
    );
    const event = rows[0];
    if (!event) throw new HttpError(404, 'Event not found');
    if (event.started) throw new HttpError(400, 'This event has already started');
    if (event.seats === 0) throw new HttpError(400, 'This event is sold out');
    if (tickets > event.seats) throw new HttpError(400, `Only ${event.seats} seats are available`);

    await db.query('UPDATE events SET seats_available = seats_available - $2 WHERE id = $1', [eventId, tickets]);
    const inserted = await db.query(
      `INSERT INTO bookings (user_id, event_id, tickets, total_price)
       VALUES ($1, $2, $3::int, $4::numeric * $3::int) RETURNING id`,
      [req.user!.id, eventId, tickets, event.price],
    );
    return inserted.rows[0].id;
  });

  await invalidateEvents();
  res.status(201).json(await findBooking(bookingId));
});

bookingsRouter.get('/bookings/me', async (req, res) => {
  const { rows } = await pool.query(
    `${BOOKING_SELECT} WHERE b.user_id = $1 ORDER BY b.booked_at DESC, b.id DESC`,
    [req.user!.id],
  );
  res.json(rows);
});

bookingsRouter.post('/bookings/:id/cancel', async (req, res) => {
  const bookingId = parseId(req.params.id, 'Booking');

  await withTransaction(async (db) => {
    const { rows } = await db.query(
      `SELECT b.user_id, b.status, b.event_id, b.tickets, e.starts_at <= now() AS started
       FROM bookings b JOIN events e ON e.id = b.event_id
       WHERE b.id = $1 FOR UPDATE OF b, e`,
      [bookingId],
    );
    const booking = rows[0];
    if (!booking) throw new HttpError(404, 'Booking not found');
    if (booking.user_id !== req.user!.id) throw new HttpError(403, 'You can only cancel your own bookings');
    if (booking.status === 'cancelled') throw new HttpError(400, 'This booking is already cancelled');
    if (booking.started) throw new HttpError(400, 'This event has already started');

    await db.query(`UPDATE bookings SET status = 'cancelled' WHERE id = $1`, [bookingId]);
    await db.query('UPDATE events SET seats_available = seats_available + $2 WHERE id = $1', [
      booking.event_id,
      booking.tickets,
    ]);
  });

  await invalidateEvents();
  res.json(await findBooking(bookingId));
});
