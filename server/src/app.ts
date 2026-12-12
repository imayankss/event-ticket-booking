import express from 'express';
import { adminRouter } from './admin';
import { authRouter, requireAdmin, requireAuth } from './auth';
import { bookingsRouter } from './bookings';
import { ensureSchema } from './db';
import { errorHandler } from './errors';
import { eventsRouter } from './events';
import { affiliatesRouter } from './affiliates';
import { promosRouter } from './promos';
import { scheduleRouter } from './schedule';
import { questionsRouter } from './questions';
import { tiersRouter } from './tiers';
import { waitlistRouter } from './waitlist';

export const app = express();

app.use(express.json());
app.use(async (_req, _res, next) => {
  await ensureSchema();
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.use('/api/auth', authRouter);
app.use('/api/events', requireAuth, eventsRouter);
app.use('/api/admin', requireAuth, requireAdmin, adminRouter);
app.use('/api', requireAuth, bookingsRouter, promosRouter, tiersRouter, waitlistRouter, questionsRouter, affiliatesRouter, scheduleRouter);

app.use(errorHandler);
