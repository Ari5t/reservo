import { Inject, Injectable, Logger } from '@nestjs/common';
import type { AvailabilityJson } from '@reservo/contracts';
import type { Redis } from 'ioredis';
import { REDIS } from '../tokens.js';

/** How long an availability answer may be served from the cache. */
export const AVAILABILITY_TTL_SECONDS = 30;

const versionKey = (venueId: string) => `catalog:avail-ver:${venueId}`;

export interface CacheRead {
  /** The venue's cache version, or `null` when Redis is unavailable (then don't write). */
  version: string | null;
  hit: AvailabilityJson | null;
}

/**
 * Availability answers per venue, versioned: invalidating a venue is one INCR, and stale
 * entries age out with their TTL. Every Redis error degrades to a cache miss.
 */
@Injectable()
export class AvailabilityCache {
  private readonly logger = new Logger('AvailabilityCache');

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async read(venueId: string, request: string): Promise<CacheRead> {
    try {
      const version = (await this.redis.get(versionKey(venueId))) ?? '0';
      const raw = await this.redis.get(this.key(venueId, version, request));
      return { version, hit: raw ? (JSON.parse(raw) as AvailabilityJson) : null };
    } catch (error) {
      this.warn('read', error);
      return { version: null, hit: null };
    }
  }

  async write(venueId: string, version: string | null, request: string, value: AvailabilityJson) {
    if (version === null) return;
    try {
      await this.redis.set(
        this.key(venueId, version, request),
        JSON.stringify(value),
        'EX',
        AVAILABILITY_TTL_SECONDS,
      );
    } catch (error) {
      this.warn('write', error);
    }
  }

  /** Makes every cached answer of the venue stale. Never throws: the TTL bounds staleness. */
  async invalidate(venueId: string): Promise<void> {
    try {
      await this.redis.incr(versionKey(venueId));
    } catch (error) {
      this.warn('invalidate', error);
    }
  }

  private key(venueId: string, version: string, request: string) {
    return `catalog:avail:${venueId}:${version}:${request}`;
  }

  private warn(operation: string, error: unknown) {
    this.logger.warn({
      msg: `availability cache ${operation} failed; continuing without it`,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
