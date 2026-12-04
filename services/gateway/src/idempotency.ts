import { createHash } from 'node:crypto';
import type { Redis } from 'ioredis';

/** A response as the gateway sends it, and as it is stored for replay. */
export interface ClientResponse {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
}

/** The few key-value operations idempotency needs; Redis in production, a Map in unit tests. */
export interface IdempotencyStore {
  /** Sets the key only if it does not exist; true when it was set. */
  reserve(key: string, value: string, ttlSeconds: number): Promise<boolean>;
  get(key: string): Promise<string | null>;
  put(key: string, value: string, ttlSeconds: number): Promise<void>;
  delete(key: string): Promise<void>;
}

export const redisIdempotencyStore = (redis: Redis): IdempotencyStore => ({
  reserve: async (key, value, ttl) => (await redis.set(key, value, 'EX', ttl, 'NX')) === 'OK',
  get: (key) => redis.get(key),
  put: async (key, value, ttl) => {
    await redis.set(key, value, 'EX', ttl);
  },
  delete: async (key) => {
    await redis.del(key);
  },
});

type StoredRecord =
  | { state: 'in-progress'; fingerprint: string }
  | {
      state: 'completed';
      fingerprint: string;
      status: number;
      headers: Record<string, string>;
      body: string;
    };

export type BeginResult =
  | { kind: 'reserved'; storeKey: string }
  | { kind: 'replay'; response: ClientResponse }
  | { kind: 'in-progress' }
  | { kind: 'mismatch' };

export const COMPLETED_TTL_SECONDS = 24 * 60 * 60;
/** 1–255 printable ASCII characters. */
export const VALID_KEY = /^[\x20-\x7e]{1,255}$/;

/** SHA-256 over method, path with query and the raw body bytes. */
export function fingerprint(method: string, url: string, body: Buffer): string {
  return createHash('sha256').update(`${method}\n${url}\n`).update(body).digest('hex');
}

/**
 * Reserve → forward → complete (status < 500) or release (5xx, timeout, network error).
 * Store errors propagate; the caller answers 503 instead of risking a duplicate.
 */
export class Idempotency {
  constructor(
    private readonly store: IdempotencyStore,
    /** How long an in-progress reservation blocks retries (upstream timeout + margin). */
    private readonly lockTtlSeconds: number,
  ) {}

  async begin(scope: string, key: string, print: string): Promise<BeginResult> {
    // The key is hashed so client-chosen characters can't collide with the scope part.
    const storeKey = `idem:${scope}:${createHash('sha256').update(key).digest('hex')}`;
    const reserved: StoredRecord = { state: 'in-progress', fingerprint: print };
    // Two attempts: the existing record may expire between SET NX and GET.
    for (let attempt = 0; attempt < 2; attempt++) {
      if (await this.store.reserve(storeKey, JSON.stringify(reserved), this.lockTtlSeconds)) {
        return { kind: 'reserved', storeKey };
      }
      const raw = await this.store.get(storeKey);
      if (raw === null) continue;
      const existing = JSON.parse(raw) as StoredRecord;
      if (existing.fingerprint !== print) return { kind: 'mismatch' };
      if (existing.state === 'in-progress') return { kind: 'in-progress' };
      return {
        kind: 'replay',
        response: {
          status: existing.status,
          headers: { ...existing.headers, 'idempotent-replayed': 'true' },
          body: Buffer.from(existing.body, 'base64'),
        },
      };
    }
    return { kind: 'in-progress' };
  }

  async complete(storeKey: string, print: string, response: ClientResponse): Promise<void> {
    if (response.status >= 500) return this.release(storeKey);
    const record: StoredRecord = {
      state: 'completed',
      fingerprint: print,
      status: response.status,
      headers: response.headers,
      body: response.body.toString('base64'),
    };
    await this.store.put(storeKey, JSON.stringify(record), COMPLETED_TTL_SECONDS);
  }

  release(storeKey: string): Promise<void> {
    return this.store.delete(storeKey);
  }
}
