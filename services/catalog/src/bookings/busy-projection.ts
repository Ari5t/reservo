import type { BookingEvent, KnownEvent } from '@reservo/contracts';
import type { PgExecutor } from '@reservo/messaging';
import { sql } from 'drizzle-orm';
import { type BookingStatus, busyIntervals } from '../db/schema.js';

export const BOOKING_EVENT_TYPES = [
  'booking.held',
  'booking.confirmed',
  'booking.cancelled',
  'booking.expired',
] as const satisfies readonly BookingEvent['type'][];

/**
 * A booking only moves forward: held, then confirmed, then cancelled or expired, which are
 * final. A later event of a lower or equal rank changes nothing, so out-of-order and repeated
 * delivery converge on the same row.
 */
export const STATUS_RANK: Record<BookingStatus, number> = {
  held: 1,
  confirmed: 2,
  cancelled: 3,
  expired: 3,
};

export const isBookingEvent = (event: KnownEvent): event is BookingEvent =>
  (BOOKING_EVENT_TYPES as readonly string[]).includes(event.type);

/** The busy-interval row a booking event describes. */
export function busyRow(event: BookingEvent): typeof busyIntervals.$inferInsert {
  const d = event.data;
  const status = event.type.slice('booking.'.length) as BookingStatus;
  return {
    bookingId: d.bookingId,
    venueId: d.venueId,
    resourceId: d.resourceId,
    period: { start: new Date(d.startsAt), end: new Date(d.endsAt) },
    status,
    holdExpiresAt: 'holdExpiresAt' in d ? new Date(d.holdExpiresAt) : null,
  };
}

/** Whether an event with status `next` replaces a stored row with status `current`. */
export const advances = (current: BookingStatus, next: BookingStatus) =>
  STATUS_RANK[next] > STATUS_RANK[current];

const rankSql = (status: unknown) =>
  sql`CASE ${status} WHEN 'held' THEN 1 WHEN 'confirmed' THEN 2 ELSE 3 END`;

/** Applies one booking event to the projection. Other event types are ignored. */
export async function applyBookingEvent(tx: PgExecutor, event: KnownEvent): Promise<void> {
  if (!isBookingEvent(event)) return;
  const row = busyRow(event);
  // A cancelled or expired event that arrives first still leaves a row: it blocks a late held.
  await tx
    .insert(busyIntervals)
    .values(row)
    .onConflictDoUpdate({
      target: busyIntervals.bookingId,
      set: {
        status: sql`excluded.status`,
        // Confirmation keeps nothing from the hold; cancelled and expired keep the last expiry.
        holdExpiresAt: sql`CASE WHEN excluded.status = 'confirmed' THEN NULL ELSE coalesce(excluded.hold_expires_at, ${busyIntervals.holdExpiresAt}) END`,
        updatedAt: sql`now()`,
      },
      setWhere: sql`${rankSql(sql`excluded.status`)} > ${rankSql(busyIntervals.status)}`,
    });
}
