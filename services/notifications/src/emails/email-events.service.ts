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
import { eq } from 'drizzle-orm';
import { CatalogClient } from '../catalog/catalog-client.js';
import type { NotificationsConfig } from '../config.js';
import { DB, type Database, type Tx } from '../db/database.module.js';
import { bookings, emails, users, venues } from '../db/schema.js';
import { CONFIG } from '../tokens.js';
import { type EmailKind, render, type Venue } from './render.js';

export const EMAIL_EVENTS_QUEUE = 'notifications.events';
export const EMAIL_EVENT_TYPES = [
  'user.registered',
  'booking.held',
  'booking.confirmed',
  'booking.cancelled',
] as const;

type EmailRow = typeof emails.$inferSelect;

/** Turns booking events into stored, logged emails for the app's lifetime. */
@Injectable()
export class EmailEventsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Emails');
  private consumer: EventConsumer | undefined;
  /** Emails inserted by an event's transaction, read once by `afterCommit`. */
  private readonly inserted = new Map<string, EmailRow[]>();

  constructor(
    @Inject(CONFIG) private readonly config: NotificationsConfig,
    @Inject(DB) private readonly db: Database,
    private readonly catalog: CatalogClient,
  ) {}

  /** Inbox handler. */
  async apply(executor: PgExecutor, event: KnownEvent): Promise<void> {
    const tx = executor as unknown as Tx;
    // A rolled-back earlier attempt may have left rows here; only this attempt's inserts count.
    this.inserted.delete(event.eventId);
    switch (event.type) {
      case 'user.registered':
        await tx
          .insert(users)
          .values({ userId: event.data.userId, email: event.data.email })
          .onConflictDoUpdate({ target: users.userId, set: { email: event.data.email } });
        return;
      case 'booking.held':
        await tx
          .insert(bookings)
          .values({ bookingId: event.data.bookingId, userId: event.data.userId })
          .onConflictDoNothing();
        return;
      case 'booking.confirmed':
        return this.email(tx, event, 'confirmed', event.data.userId);
      case 'booking.cancelled': {
        const [held] = await tx
          .select({ userId: bookings.userId })
          .from(bookings)
          .where(eq(bookings.bookingId, event.data.bookingId));
        return this.email(tx, event, 'cancelled', held?.userId);
      }
      default:
        return;
    }
  }

  private async email(
    tx: Tx,
    event: Extract<KnownEvent, { type: 'booking.confirmed' | 'booking.cancelled' }>,
    kind: EmailKind,
    userId: string | undefined,
  ): Promise<void> {
    const { bookingId } = event.data;
    const [user] = userId
      ? await tx.select().from(users).where(eq(users.userId, userId))
      : [undefined];
    if (!user) {
      // Never the address: it is unknown, and a warning must not leak one anyway.
      this.logger.warn({ msg: 'no recipient for booking email', kind, bookingId });
      return;
    }
    // shortcut: the venue lookup runs inside the inbox transaction; fine at prefetch 1, move it out if throughput matters
    const venue = await this.venueOf(tx, event.data.venueId);
    const { subject, body } = render(kind, event.data, venue);
    const rows = await tx
      .insert(emails)
      .values({ kind, bookingId, recipient: user.email, subject, body })
      .onConflictDoNothing()
      .returning();
    if (rows.length) this.inserted.set(event.eventId, rows);
  }

  /** The venue from Catalog or, once it is no longer public, as an earlier email saw it. */
  private async venueOf(tx: Tx, venueId: string): Promise<Venue | null> {
    const venue = await this.catalog.getVenue(venueId);
    if (venue) {
      await tx
        .insert(venues)
        .values({ venueId, ...venue })
        .onConflictDoUpdate({ target: venues.venueId, set: venue });
      return venue;
    }
    const [known] = await tx.select().from(venues).where(eq(venues.venueId, venueId));
    return known ?? null;
  }

  async onApplicationBootstrap(): Promise<void> {
    this.consumer = await consumeEvents({
      url: this.config.RABBITMQ_URL,
      queue: EMAIL_EVENTS_QUEUE,
      routingKeys: EMAIL_EVENT_TYPES,
      store: new DrizzleInboxStore(this.db),
      handle: (tx, event) => this.apply(tx, event),
      // The "send": only emails whose transaction committed are logged.
      afterCommit: (event) => {
        for (const row of this.inserted.get(event.eventId) ?? []) {
          this.logger.log({
            msg: 'email sent',
            to: row.recipient,
            subject: row.subject,
            body: row.body,
          });
        }
        this.inserted.delete(event.eventId);
        return Promise.resolve();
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
