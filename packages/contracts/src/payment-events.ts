import { z } from 'zod';
import { eventEnvelope } from './envelope.js';

const ids = { paymentId: z.uuid(), bookingId: z.uuid() };
const money = {
  /** Minor currency units. */
  amount: z.number().int().nonnegative(),
  currency: z.string().regex(/^[A-Z]{3}$/, 'expected an ISO 4217 code in capitals'),
};

/** payment.succeeded v1: the client's card was charged. Booking confirms the hold. */
export const paymentSucceededV1 = eventEnvelope(
  'payment.succeeded',
  1,
  z.strictObject({ ...ids, ...money }),
);
/** payment.failed v1: the card was declined. Booking releases the slot. */
export const paymentFailedV1 = eventEnvelope(
  'payment.failed',
  1,
  z.strictObject({ ...ids, reason: z.string().max(200) }),
);
/** payment.refunded v1: a charge was returned in full. */
export const paymentRefundedV1 = eventEnvelope(
  'payment.refunded',
  1,
  z.strictObject({ ...ids, ...money }),
);

export type PaymentSucceededV1 = z.infer<typeof paymentSucceededV1>;
export type PaymentFailedV1 = z.infer<typeof paymentFailedV1>;
export type PaymentRefundedV1 = z.infer<typeof paymentRefundedV1>;
