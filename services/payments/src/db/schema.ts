import { paymentStatuses } from '@reservo/contracts';
import { inbox, outbox } from '@reservo/messaging';
import { sql } from 'drizzle-orm';
import { boolean, char, check, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export { inbox, outbox };

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id').notNull().unique(),
    // Null only on the row left by a booking that ended before its `booking.held` arrived.
    userId: uuid('user_id'),
    /** Minor currency units. */
    amount: integer('amount'),
    currency: char('currency', { length: 3 }),
    status: text('status', { enum: paymentStatuses }).notNull(),
    intentId: text('intent_id').unique(),
    /** Only while `pending`; never logged. */
    clientSecret: text('client_secret'),
    /** Set once the booking expired or was cancelled; never cleared. */
    bookingEnded: boolean('booking_ended').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    check(
      'payments_status_check',
      sql`${t.status} IN ('pending', 'succeeded', 'failed', 'cancelled', 'refunded')`,
    ),
  ],
);

/** Stripe event ids already handled by the webhook (Stripe ids are `evt_...`, not UUIDs). */
export const stripeEvents = pgTable('stripe_events', {
  eventId: text('event_id').primaryKey(),
  type: text('type').notNull(),
  processedAt: timestamp('processed_at', { withTimezone: true }).notNull(),
});

export type PaymentRow = typeof payments.$inferSelect;
