import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { GatewayConfig } from './config.js';
import { GatewayError } from './problem.js';
import { CONFIG, REDIS } from './tokens.js';

// INCR and set the expiry only on the first hit of the window, atomically.
const HIT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count`;

/**
 * Fixed-window counters in Redis, shared by all gateway instances.
 * shortcut: up to 2x the limit across a window edge; switch to a sliding window if that matters.
 */
@Injectable()
export class RateLimiter {
  private readonly logger = new Logger(RateLimiter.name);

  constructor(
    @Inject(CONFIG) private readonly config: GatewayConfig,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** Counts one request; throws 429 over the limit. Fails open if Redis is unavailable. */
  async hit(kind: 'ip' | 'user', id: string, now = Date.now()): Promise<void> {
    const window = this.config.RATE_LIMIT_WINDOW_SECONDS;
    const max = kind === 'ip' ? this.config.RATE_LIMIT_IP_MAX : this.config.RATE_LIMIT_USER_MAX;
    const nowSeconds = Math.floor(now / 1000);
    const windowStart = nowSeconds - (nowSeconds % window);
    let count: number;
    try {
      count = Number(await this.redis.eval(HIT, 1, `rl:${kind}:${id}:${windowStart}`, window));
    } catch (error) {
      this.logger.warn(`rate limit skipped, Redis unavailable: ${(error as Error).message}`);
      return;
    }
    if (count > max) {
      const retryAfter = Math.max(1, windowStart + window - nowSeconds);
      throw new GatewayError(HttpStatus.TOO_MANY_REQUESTS, 'Too many requests, slow down.', {
        'retry-after': String(retryAfter),
      });
    }
  }
}
