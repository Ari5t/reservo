import { z } from 'zod';
import { bookingStatuses } from './booking.js';

const offsetTimestamp = z.iso.datetime({ offset: true });

// ---- Requests ----

/** `startsAt` carries an offset; Booking turns it into an instant. */
export const bookingCreateDto = z.strictObject({
  venueId: z.uuid(),
  serviceId: z.uuid(),
  resourceId: z.uuid(),
  startsAt: offsetTimestamp,
});

export const pagingQuery = {
  limit: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(50))
    .optional(),
  cursor: z.string().max(200).optional(),
};

export const bookingListQuery = z.strictObject(pagingQuery);

/** A venue's bookings for its owner: those starting at or after `from` (default: now). */
export const ownerBookingListQuery = z.strictObject({
  ...pagingQuery,
  from: offsetTimestamp.optional(),
});

export type BookingCreateDto = z.infer<typeof bookingCreateDto>;
export type BookingListQuery = z.infer<typeof bookingListQuery>;
export type OwnerBookingListQuery = z.infer<typeof ownerBookingListQuery>;

// ---- Responses ----

export const bookingJson = z.strictObject({
  id: z.uuid(),
  venueId: z.uuid(),
  serviceId: z.uuid(),
  resourceId: z.uuid(),
  startsAt: offsetTimestamp,
  endsAt: offsetTimestamp,
  status: z.enum(bookingStatuses),
  holdExpiresAt: offsetTimestamp.nullable(),
  price: z.number().int(),
  currency: z.string(),
  createdAt: offsetTimestamp,
});
export const bookingListJson = z.strictObject({
  items: z.array(bookingJson),
  nextCursor: z.string().nullable(),
});

export type BookingJson = z.infer<typeof bookingJson>;
export type BookingListJson = z.infer<typeof bookingListJson>;
