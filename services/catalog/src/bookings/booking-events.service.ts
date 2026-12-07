import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { consumeEvents, DrizzleInboxStore, type EventConsumer } from '@reservo/messaging';
import { AvailabilityCache } from '../cache/availability-cache.js';
import type { CatalogConfig } from '../config.js';
import { DB, type Database } from '../db/database.module.js';
import { CONFIG } from '../tokens.js';
import { applyBookingEvent, BOOKING_EVENT_TYPES, isBookingEvent } from './busy-projection.js';

export const BOOKING_EVENTS_QUEUE = 'catalog.booking-events';

/** Keeps the busy-time projection in step with booking events for the app's lifetime. */
@Injectable()
export class BookingEventsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('BookingEvents');
  private consumer: EventConsumer | undefined;

  constructor(
    @Inject(CONFIG) private readonly config: CatalogConfig,
    @Inject(DB) private readonly db: Database,
    private readonly cache: AvailabilityCache,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.consumer = await consumeEvents({
      url: this.config.RABBITMQ_URL,
      queue: BOOKING_EVENTS_QUEUE,
      routingKeys: BOOKING_EVENT_TYPES,
      store: new DrizzleInboxStore(this.db),
      handle: applyBookingEvent,
      // After commit, so a request that misses the cache already reads the new busy time.
      afterCommit: async (event) => {
        if (isBookingEvent(event)) await this.cache.invalidate(event.data.venueId);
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
