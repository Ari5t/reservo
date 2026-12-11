import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type BeforeApplicationShutdown,
} from '@nestjs/common';
import { and, asc, eq, inArray, lte } from 'drizzle-orm';
import { DB, type Database } from '../db/database.module.js';
import { bookings } from '../db/schema.js';
import { CLOCK, type Clock } from '../tokens.js';
import { recordTransition } from './transitions.js';

export const EXPIRY_TICK_MS = 10_000;
export const EXPIRY_BATCH = 100;

/** Moves holds that ran out to `expired`, publishing `booking.expired`. Safe to run on several instances. */
@Injectable()
export class ExpiryWorker implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly logger = new Logger(ExpiryWorker.name);
  private timer: NodeJS.Timeout | undefined;
  private current: Promise<number> | undefined;
  private stopping = false;
  /** Rows per transaction; tests lower it so two workers contend. */
  batchSize = EXPIRY_BATCH;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      this.tick().catch((error: unknown) =>
        this.logger.error(`expiry tick failed: ${error instanceof Error ? error.message : ''}`),
      );
    }, EXPIRY_TICK_MS);
  }

  async beforeApplicationShutdown(): Promise<void> {
    this.stopping = true;
    clearInterval(this.timer);
    await this.current?.catch(() => undefined);
  }

  /** Expires every overdue hold, a batch at a time. A tick still running makes this a no-op. */
  async tick(): Promise<number> {
    if (this.current || this.stopping) return 0;
    this.current = this.expireAll();
    try {
      return await this.current;
    } finally {
      this.current = undefined;
    }
  }

  private async expireAll(): Promise<number> {
    let total = 0;
    for (;;) {
      const count = await this.expireBatch();
      total += count;
      if (count < this.batchSize || this.stopping) return total;
    }
  }

  private expireBatch(): Promise<number> {
    const now = this.clock();
    return this.db.transaction(async (tx) => {
      // SKIP LOCKED: rows another instance holds are left to it.
      const due = tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(and(eq(bookings.status, 'held'), lte(bookings.holdExpiresAt, now)))
        .orderBy(asc(bookings.holdExpiresAt))
        .limit(this.batchSize)
        .for('update', { skipLocked: true });
      const expired = await tx
        .update(bookings)
        .set({ status: 'expired', updatedAt: now })
        .where(and(inArray(bookings.id, due), eq(bookings.status, 'held')))
        .returning();
      for (const row of expired) await recordTransition(tx, row, 'expired');
      return expired.length;
    });
  }
}
