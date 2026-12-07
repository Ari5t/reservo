import { Inject, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS } from '../tokens.js';

/**
 * No offline queue, no retries and a short command timeout: when Redis is down, cache calls
 * fail fast and Catalog answers from the database instead of hanging.
 */
export const createRedis = (url: string) =>
  new Redis(url, { enableOfflineQueue: false, maxRetriesPerRequest: 0, commandTimeout: 200 });

/** Waits briefly for Redis at startup and disconnects on shutdown. */
export class RedisLifecycle implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('Redis');

  constructor(@Inject(REDIS) private readonly redis: Redis) {
    // ioredis reconnects on its own; failed commands are logged where they happen.
    redis.on('error', (error: Error) => this.logger.debug(`connection error: ${error.message}`));
  }

  async onModuleInit(): Promise<void> {
    if (this.redis.status === 'ready') return;
    const ready = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), 2_000);
      this.redis.once('ready', () => {
        clearTimeout(timer);
        resolve(true);
      });
    });
    // Not fatal: availability is computed without the cache until Redis is back.
    if (!ready) this.logger.warn('Redis is not reachable yet');
  }

  onApplicationShutdown(): void {
    this.redis.disconnect();
  }
}
