import { Redis } from '@upstash/redis';

/** The few key-value operations the app needs; every key expires after `ttl` seconds. */
export interface KeyValueStore {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttl: number): Promise<void>;
  /** Increments a counter, starting its TTL on the first hit. Returns the new count. */
  incr(key: string, ttl: number): Promise<number>;
  del(key: string): Promise<void>;
}

/** Upstash Redis over HTTPS, which suits serverless functions (no open connections). */
class RedisStore implements KeyValueStore {
  constructor(private redis = Redis.fromEnv()) {}

  get<T>(key: string) {
    return this.redis.get<T>(key);
  }
  async set(key: string, value: unknown, ttl: number) {
    await this.redis.set(key, value, { ex: ttl });
  }
  async incr(key: string, ttl: number) {
    const count = await this.redis.incr(key);
    if (count === 1) await this.redis.expire(key, ttl);
    return count;
  }
  async del(key: string) {
    await this.redis.del(key);
  }
}

/** In-process fallback for tests and local development without Redis. */
export class MemoryStore implements KeyValueStore {
  private data = new Map<string, { value: unknown; expires: number }>();

  async get<T>(key: string) {
    const entry = this.data.get(key);
    if (!entry || entry.expires < Date.now()) return null;
    return entry.value as T;
  }
  async set(key: string, value: unknown, ttl: number) {
    this.data.set(key, { value, expires: Date.now() + ttl * 1000 });
  }
  async incr(key: string, ttl: number) {
    const current = await this.get<number>(key);
    const expires = current === null ? Date.now() + ttl * 1000 : this.data.get(key)!.expires;
    this.data.set(key, { value: (current ?? 0) + 1, expires });
    return (current ?? 0) + 1;
  }
  async del(key: string) {
    this.data.delete(key);
  }
  clear() {
    this.data.clear();
  }
}

// Upstash's own env names, or the KV_* names the Vercel Marketplace integration injects.
const { UPSTASH_REDIS_REST_URL, KV_REST_API_URL } = process.env;
export const store: KeyValueStore = UPSTASH_REDIS_REST_URL || KV_REST_API_URL ? new RedisStore() : new MemoryStore();
