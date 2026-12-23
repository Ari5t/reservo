import type { BookingJson } from '@reservo/contracts';
import type { BookingRow } from '../db/schema.js';

export const toBookingJson = (row: BookingRow): BookingJson => ({
  id: row.id,
  venueId: row.venueId,
  serviceId: row.serviceId,
  resourceId: row.resourceId,
  startsAt: row.period.start.toISOString(),
  endsAt: row.period.end.toISOString(),
  status: row.status,
  holdExpiresAt: row.holdExpiresAt?.toISOString() ?? null,
  price: row.price,
  currency: row.currency,
  createdAt: row.createdAt.toISOString(),
  cancelledBy: row.cancelledBy,
  cancelReason: row.cancelReason,
});
