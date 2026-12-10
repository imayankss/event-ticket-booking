import bcrypt from 'bcryptjs';
import { readFileSync } from 'fs';
import { join } from 'path';
import { Pool, PoolClient } from 'pg';

/** Shared connection pool. Neon connection strings carry `sslmode=require`. */
export const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

/** Creates the admin account from ADMIN_EMAIL / ADMIN_PASSWORD if it doesn't exist yet. */
export async function seedAdmin() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ('Admin', $1, $2, 'admin')
     ON CONFLICT (email) DO NOTHING`,
    [ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(ADMIN_PASSWORD, 10)],
  );
}

/** Runs `work` in a transaction, committing on success and rolling back on any error. */
export async function withTransaction<T>(work: (db: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

let ready: Promise<void> | undefined;

/** Creates tables and the admin once per process (cold start). Safe to call repeatedly. */
export function ensureSchema() {
  ready ??= pool.query(readFileSync(join(__dirname, 'schema.sql'), 'utf8')).then(seedAdmin);
  return ready;
}
