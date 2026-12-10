import express from 'express';
import { authRouter } from './auth';
import { ensureSchema } from './db';
import { errorHandler } from './errors';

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

app.use(errorHandler);
