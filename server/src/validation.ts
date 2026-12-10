import { z } from 'zod';
import { HttpError } from './errors';

/** A whole number of at least 1, with one message for every way it can be wrong. */
export const positiveInt = (label: string) => {
  const message = `${label} must be a whole number of at least 1`;
  return z.number(message).int(message).min(1, message);
};

/** Parses an `:id` route param; anything that isn't an integer can't match a row. */
export const parseId = (raw: string, what: string) => {
  const id = Number(raw);
  if (!Number.isInteger(id)) throw new HttpError(404, `${what} not found`);
  return id;
};
