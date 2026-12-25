import { bookingStatuses, cancellers } from '@reservo/contracts';
import { inbox, outbox } from '@reservo/messaging';
import { sql } from 'drizzle-orm';
import {
  char,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { tstzrange } from './ranges.js';

export { inbox, outbox };

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull(),
    venueId: uuid('venue_id').notNull(),
    serviceId: uuid('service_id').notNull(),
    resourceId: uuid('resource_id').notNull(),
    /** Half-open `[start, end)`. The migration adds the exclusion constraint on it. */
    period: tstzrange('period').notNull(),
    status: text('status', { enum: bookingStatuses }).notNull(),
    holdExpiresAt: timestamp('hold_expires_at', { withTimezone: true }),
    /** Who cancelled and why; null when a failed payment did, or before this was recorded. */
    cancelledBy: text('cancelled_by', { enum: cancellers }),
    cancelReason: text('cancel_reason'),
    /** Minor currency units for the whole booking, as Catalog offered it. */
    price: integer('price').notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    requestHash: text('request_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    check(
      'bookings_status_check',
      sql`${t.status} IN ('held', 'confirmed', 'cancelled', 'expired')`,
    ),
    unique('bookings_user_key_unique').on(t.userId, t.idempotencyKey),
    index('bookings_user_list_idx').on(t.userId, sql`${t.createdAt} DESC`, sql`${t.id} DESC`),
    index('bookings_venue_start_idx').on(t.venueId, sql`lower(${t.period})`, t.id),
    index('bookings_hold_expiry_idx')
      .on(t.holdExpiresAt)
      .where(sql`${t.status} = 'held'`),
  ],
);

export type BookingRow = typeof bookings.$inferSelect;
