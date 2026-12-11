import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { consumeEvents, DrizzleInboxStore, type EventConsumer } from '@reservo/messaging';
import type { PaymentsConfig } from '../config.js';
import { DB, type Database } from '../db/database.module.js';
import { CONFIG } from '../tokens.js';
import { PaymentsService } from './payments.service.js';

export const BOOKING_EVENTS_QUEUE = 'payments.booking-events';

/** Reacts to the booking events that start or end a payment, for the app's lifetime. */
@Injectable()
export class BookingEventsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('BookingEvents');
  private consumer: EventConsumer | undefined;

  constructor(
    @Inject(CONFIG) private readonly config: PaymentsConfig,
    @Inject(DB) private readonly db: Database,
    private readonly payments: PaymentsService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.consumer = await consumeEvents({
      url: this.config.RABBITMQ_URL,
      queue: BOOKING_EVENTS_QUEUE,
      routingKeys: ['booking.held', 'booking.expired', 'booking.cancelled'],
      store: new DrizzleInboxStore(this.db),
      handle: (tx, event) => this.payments.onBookingEvent(tx, event),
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
