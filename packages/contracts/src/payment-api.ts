import { z } from 'zod';

export const paymentStatuses = ['pending', 'succeeded', 'failed', 'cancelled', 'refunded'] as const;
export type PaymentStatus = (typeof paymentStatuses)[number];

export const paymentQuery = z.strictObject({ bookingId: z.uuid() });

export const paymentJson = z.strictObject({
  id: z.uuid(),
  bookingId: z.uuid(),
  status: z.enum(paymentStatuses),
  amount: z.number().int(),
  currency: z.string(),
  /** Only while `pending`: the frontend confirms the card with it. */
  clientSecret: z.string().optional(),
});

export type PaymentQuery = z.infer<typeof paymentQuery>;
export type PaymentJson = z.infer<typeof paymentJson>;
