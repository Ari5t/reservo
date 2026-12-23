import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { type KnownEvent, OWNER_BLOCKED } from '@reservo/contracts';
import {
  consumeEvents,
  DrizzleInboxStore,
  type EventConsumer,
  newEvent,
  type PgExecutor,
  recordEvent,
} from '@reservo/messaging';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { AvailabilityCache } from '../cache/availability-cache.js';
import type { CatalogConfig } from '../config.js';
import { DB, type Database } from '../db/database.module.js';
import { venues } from '../db/schema.js';
import { CONFIG } from '../tokens.js';

export const USER_EVENTS_QUEUE = 'catalog.user-events';

/**
 * A blocked owner's active venues are suspended and pending ones rejected. One statement, so
 * an approval that commits while it waits for the row is seen and suspended.
 */
export async function takeDownVenues(tx: PgExecutor, event: KnownEvent): Promise<void> {
  if (event.type !== 'user.blocked') return;
  const changed = await tx
    .update(venues)
    .set({
      status: sql`CASE ${venues.status} WHEN 'active' THEN 'suspended' ELSE 'rejected' END`,
      statusReason: OWNER_BLOCKED,
      revision: sql`${venues.revision} + 1`,
      updatedAt: new Date(),
    })
    .where(
      and(eq(venues.ownerId, event.data.userId), inArray(venues.status, ['active', 'pending'])),
    )
    .returning({ venueId: venues.id, revision: venues.revision });
  for (const data of changed) await recordEvent(tx, newEvent('venue.updated', 1, data));
}

/** Applies user events for the app's lifetime; its own queue, so a failure never delays bookings. */
@Injectable()
export class UserEventsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('UserEvents');
  private consumer: EventConsumer | undefined;

  constructor(
    @Inject(CONFIG) private readonly config: CatalogConfig,
    @Inject(DB) private readonly db: Database,
    private readonly cache: AvailabilityCache,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.consumer = await consumeEvents({
      url: this.config.RABBITMQ_URL,
      queue: USER_EVENTS_QUEUE,
      routingKeys: ['user.blocked'],
      store: new DrizzleInboxStore(this.db),
      handle: takeDownVenues,
      afterCommit: async (event) => {
        if (event.type !== 'user.blocked') return;
        const owned = await this.db
          .select({ id: venues.id })
          .from(venues)
          .where(eq(venues.ownerId, event.data.userId));
        await Promise.all(owned.map((v) => this.cache.invalidate(v.id)));
      },
      logger: {
        info: (message, context) => this.logger.log({ ...context, msg: message }),
        warn: (message, context) => this.logger.warn({ ...context, msg: message }),
      },
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.consumer?.stop();
  }
}
