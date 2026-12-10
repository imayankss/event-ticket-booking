import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

/** An error that maps directly to an HTTP status and a client-facing message. */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Turns thrown errors into `{ error }` JSON responses. */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof ZodError) return res.status(400).json({ error: err.issues[0].message });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
};
