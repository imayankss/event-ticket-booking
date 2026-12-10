import { readFileSync } from 'fs';
import { join } from 'path';
import { Pool } from 'pg';

/** Shared connection pool. Neon connection strings carry `sslmode=require`. */
export const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

let ready: Promise<unknown> | undefined;

/** Creates tables once per process (cold start). Safe to call repeatedly. */
export function ensureSchema() {
  ready ??= pool.query(readFileSync(join(__dirname, 'schema.sql'), 'utf8'));
  return ready;
}
