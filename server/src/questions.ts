import { Router } from 'express';
import { PoolClient } from 'pg';
import { z } from 'zod';
import { requireAdmin } from './auth';
import { pool } from './db';
import { HttpError } from './errors';
import { parseId } from './validation';

const questionSchema = z.object({
  label: z.string().trim().min(1, 'Question is required').max(200),
  required: z.boolean().default(false),
});

/** Answers sent with a booking, keyed by question id. */
export const answersSchema = z.record(z.string(), z.string().trim().max(500)).optional();

/** Saves a booking's answers inside its transaction; a missing required answer aborts the booking. */
export async function saveAnswers(db: PoolClient, eventId: number, bookingId: number, answers: Record<string, string> = {}) {
  const { rows: questions } = await db.query('SELECT id, label, required FROM questions WHERE event_id = $1 ORDER BY id', [eventId]);
  for (const q of questions) {
    const answer = answers[q.id]?.trim();
    if (!answer) {
      if (q.required) throw new HttpError(400, `Please answer: ${q.label}`);
      continue;
    }
    await db.query('INSERT INTO booking_answers (booking_id, question_id, answer) VALUES ($1, $2, $3)', [bookingId, q.id, answer]);
  }
}

export const questionsRouter = Router();

questionsRouter.get('/events/:id/questions', async (req, res) => {
  const { rows } = await pool.query('SELECT id, label, required FROM questions WHERE event_id = $1 ORDER BY id', [
    parseId(req.params.id, 'Event'),
  ]);
  res.json(rows);
});

questionsRouter.post('/admin/events/:id/questions', requireAdmin, async (req, res) => {
  const q = questionSchema.parse(req.body);
  const { rows } = await pool
    .query('INSERT INTO questions (event_id, label, required) VALUES ($1, $2, $3) RETURNING id, label, required', [
      parseId(req.params.id, 'Event'), q.label, q.required,
    ])
    .catch((err) => {
      if (err.code === '23503') throw new HttpError(404, 'Event not found');
      throw err;
    });
  res.status(201).json(rows[0]);
});

questionsRouter.delete('/admin/questions/:id', requireAdmin, async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM questions WHERE id = $1', [parseId(req.params.id, 'Question')]);
  if (!rowCount) throw new HttpError(404, 'Question not found');
  res.status(204).end();
});
