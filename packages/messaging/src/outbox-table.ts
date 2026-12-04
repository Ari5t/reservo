import { sql } from 'drizzle-orm';
import {
  bigserial,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * Outbox table. Each service re-exports it from its own Drizzle schema so the table
 * lives in that service's database and is created by that service's migrations.
 */
export const outbox = pgTable(
  'outbox',
  {
    /** The event id; also the AMQP message id consumers deduplicate on. */
    id: uuid('id').primaryKey(),
    type: text('type').notNull(),
    version: integer('version').notNull(),
    /** The full event envelope, as validated against its contract. */
    payload: jsonb('payload').notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
    /** Insertion order; the relay publishes in this order. */
    seq: bigserial('seq', { mode: 'number' }).notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
  },
  (t) => [
    index('outbox_unpublished_seq_idx')
      .on(t.seq)
      .where(sql`${t.publishedAt} is null`),
  ],
);

export type OutboxRow = typeof outbox.$inferSelect;
