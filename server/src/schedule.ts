import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin } from './auth';
import { pool } from './db';
import { HttpError } from './errors';
import { parseId } from './validation';

const itemSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120),
  speaker: z.string().trim().max(120).default(''),
  startsAt: z.iso.datetime({ offset: true, error: 'Start time must be an ISO date' }),
});

const ITEM_COLUMNS = `id, title, speaker, starts_at AS "startsAt"`;

export const scheduleRouter = Router();

scheduleRouter.get('/events/:id/schedule', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${ITEM_COLUMNS} FROM schedule_items WHERE event_id = $1 ORDER BY starts_at, id`,
    [parseId(req.params.id, 'Event')],
  );
  res.json(rows);
});

scheduleRouter.post('/admin/events/:id/schedule', requireAdmin, async (req, res) => {
  const item = itemSchema.parse(req.body);
  const { rows } = await pool
    .query(
      `INSERT INTO schedule_items (event_id, title, speaker, starts_at) VALUES ($1, $2, $3, $4) RETURNING ${ITEM_COLUMNS}`,
      [parseId(req.params.id, 'Event'), item.title, item.speaker, item.startsAt],
    )
    .catch((err) => {
      if (err.code === '23503') throw new HttpError(404, 'Event not found');
      throw err;
    });
  res.status(201).json(rows[0]);
});

scheduleRouter.delete('/admin/schedule/:id', requireAdmin, async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM schedule_items WHERE id = $1', [parseId(req.params.id, 'Item')]);
  if (!rowCount) throw new HttpError(404, 'Schedule item not found');
  res.status(204).end();
});
