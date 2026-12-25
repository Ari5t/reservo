import { type BookingStatus, type Canceller, type KnownEvent } from '@reservo/contracts';
import { newEvent, recordEvent } from '@reservo/messaging';
import { and, eq, inArray, type SQL } from 'drizzle-orm';
import type { Tx } from '../db/database.module.js';
import { type BookingRow, bookings } from '../db/schema.js';

/** The only allowed moves; `cancelled` and `expired` are final. */
export const ALLOWED: Record<BookingStatus, readonly BookingStatus[]> = {
  held: ['confirmed', 'cancelled', 'expired'],
  confirmed: ['cancelled'],
  cancelled: [],
  expired: [],
};

export const canTransition = (from: BookingStatus, to: BookingStatus): boolean =>
  ALLOWED[from].includes(to);

const period = (row: BookingRow) => ({
  bookingId: row.id,
  venueId: row.venueId,
  resourceId: row.resourceId,
  startsAt: row.period.start.toISOString(),
  endsAt: row.period.end.toISOString(),
});

/** The event that announces a booking's new status. */
function eventFor(row: BookingRow, to: BookingStatus): KnownEvent {
  switch (to) {
    case 'confirmed':
      return newEvent('booking.confirmed', 1, { ...period(row), userId: row.userId });
    case 'cancelled':
      return newEvent('booking.cancelled', 1, {
        ...period(row),
        ...(row.cancelledBy && { cancelledBy: row.cancelledBy }),
        ...(row.cancelReason && { reason: row.cancelReason }),
      });
    case 'expired':
      return newEvent('booking.expired', 1, period(row));
    case 'held':
      throw new Error('a booking never moves to held; creation records booking.held');
  }
}

/** Records the event for a row that has just moved to `to`, in the caller's transaction. */
export const recordTransition = (tx: Tx, row: BookingRow, to: BookingStatus) =>
  recordEvent(tx, eventFor(row, to));

/**
 * Moves one booking to `to` only if it is still in one of the `from` states, and records the
 * matching event in the same transaction. `undefined`: it was not in an allowed state, so
 * nothing changed and nothing was recorded; the caller decides the answer.
 * `scope` narrows the row further (for example to one user).
 * `cancellation` is stored on the row, and the event is built from the row, so they agree.
 */
export async function transition(
  tx: Tx,
  bookingId: string,
  from: readonly BookingStatus[],
  to: BookingStatus,
  now: Date,
  scope?: SQL,
  cancellation?: { by: Canceller; reason?: string },
): Promise<BookingRow | undefined> {
  if (!from.every((state) => canTransition(state, to))) {
    throw new Error(`transition to ${to} is not allowed from ${from.join(', ')}`);
  }
  const [row] = await tx
    .update(bookings)
    .set({
      status: to,
      updatedAt: now,
      ...(cancellation && { cancelledBy: cancellation.by, cancelReason: cancellation.reason }),
    })
    .where(and(eq(bookings.id, bookingId), inArray(bookings.status, [...from]), scope))
    .returning();
  if (row) await recordTransition(tx, row, to);
  return row;
}
