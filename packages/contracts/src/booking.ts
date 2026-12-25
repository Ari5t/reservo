import { z } from 'zod';
import { eventEnvelope } from './envelope.js';

// UTC only (`Z`): producers never send local offsets in events.
const utc = z.iso.datetime();

const period = {
  bookingId: z.uuid(),
  venueId: z.uuid(),
  resourceId: z.uuid(),
  startsAt: utc,
  endsAt: utc,
};

const endsAfterStarts = (d: { startsAt: string; endsAt: string }) =>
  Date.parse(d.endsAt) > Date.parse(d.startsAt);
const periodError = { message: 'endsAt must be after startsAt', path: ['endsAt'] };

export const bookingStatuses = ['held', 'confirmed', 'cancelled', 'expired'] as const;
export type BookingStatus = (typeof bookingStatuses)[number];

/** Who cancelled a booking: its client, the venue's owner, or platform staff. */
export const cancellers = ['client', 'owner', 'staff'] as const;
export type Canceller = (typeof cancellers)[number];

/** booking.held v1: a slot is held until `holdExpiresAt` while the client pays. */
export const bookingHeldV1 = eventEnvelope(
  'booking.held',
  1,
  z
    .strictObject({
      ...period,
      userId: z.uuid(),
      holdExpiresAt: utc,
      /** Minor currency units for the whole booking; Payments creates the Payment Intent from it. */
      price: z.number().int().nonnegative(),
      currency: z.string().regex(/^[A-Z]{3}$/, 'expected an ISO 4217 code in capitals'),
    })
    .refine(endsAfterStarts, periodError),
);
/** booking.confirmed v1: payment succeeded; the slot is booked. */
export const bookingConfirmedV1 = eventEnvelope(
  'booking.confirmed',
  1,
  z.strictObject({ ...period, userId: z.uuid() }).refine(endsAfterStarts, periodError),
);
/** booking.cancelled v1: the booking no longer occupies the slot. */
export const bookingCancelledV1 = eventEnvelope(
  'booking.cancelled',
  1,
  z
    .strictObject({
      ...period,
      /** Both absent when a failed payment cancelled it. */
      cancelledBy: z.enum(cancellers).optional(),
      reason: z.string().min(1).max(500).optional(),
    })
    .refine(endsAfterStarts, periodError),
);
/** booking.expired v1: the hold ran out unpaid. */
export const bookingExpiredV1 = eventEnvelope(
  'booking.expired',
  1,
  z.strictObject(period).refine(endsAfterStarts, periodError),
);

export type BookingHeldV1 = z.infer<typeof bookingHeldV1>;
export type BookingConfirmedV1 = z.infer<typeof bookingConfirmedV1>;
export type BookingCancelledV1 = z.infer<typeof bookingCancelledV1>;
export type BookingExpiredV1 = z.infer<typeof bookingExpiredV1>;
export type BookingEvent =
  BookingHeldV1 | BookingConfirmedV1 | BookingCancelledV1 | BookingExpiredV1;
