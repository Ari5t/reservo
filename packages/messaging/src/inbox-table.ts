import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Inbox table: ids of events a consumer has already processed. Each consuming service
 * re-exports it from its own Drizzle schema, as with the outbox.
 */
export const inbox = pgTable('inbox', {
  /** The event id (AMQP message id). */
  eventId: uuid('event_id').primaryKey(),
  type: text('type').notNull(),
  processedAt: timestamp('processed_at', { withTimezone: true }).notNull().defaultNow(),
});

export type InboxRow = typeof inbox.$inferSelect;
