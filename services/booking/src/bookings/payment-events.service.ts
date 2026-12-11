import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { KnownEvent } from '@reservo/contracts';
import {
  consumeEvents,
  DrizzleInboxStore,
  type EventConsumer,
  type PgExecutor,
} from '@reservo/messaging';
import type { BookingConfig } from '../config.js';
import { DB, type Database, type Tx } from '../db/database.module.js';
import { CLOCK, type Clock, CONFIG } from '../tokens.js';
import { transition } from './transitions.js';

export const PAYMENT_EVENTS_QUEUE = 'booking.payment-events';

/** Confirms or cancels held bookings from payment results for the app's lifetime. */
@Injectable()
export class PaymentEventsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('PaymentEvents');
  private consumer: EventConsumer | undefined;

  constructor(
    @Inject(CONFIG) private readonly config: BookingConfig,
    @Inject(DB) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Inbox handler. A booking that is no longer `held` is left alone: the payment is Payments' to undo. */
  async apply(tx: PgExecutor, event: KnownEvent): Promise<void> {
    if (event.type !== 'payment.succeeded' && event.type !== 'payment.failed') return;
    const to = event.type === 'payment.succeeded' ? 'confirmed' : 'cancelled';
    // Confirming a hold that is overdue but not swept yet is fine: nobody else can hold the slot.
    const row = await transition(
      tx as unknown as Tx,
      event.data.bookingId,
      ['held'],
      to,
      this.clock(),
    );
    if (!row)
      this.logger.log({ msg: 'payment event for a booking that is not held', type: event.type });
  }

  async onApplicationBootstrap(): Promise<void> {
    this.consumer = await consumeEvents({
      url: this.config.RABBITMQ_URL,
      queue: PAYMENT_EVENTS_QUEUE,
      routingKeys: ['payment.succeeded', 'payment.failed'],
      store: new DrizzleInboxStore(this.db),
      handle: (tx, event) => this.apply(tx, event),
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
