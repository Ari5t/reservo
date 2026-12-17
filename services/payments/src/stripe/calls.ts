import type Stripe from 'stripe';

/**
 * The three Stripe calls Payments makes. Every one carries an idempotency key derived from our
 * own ids, so a retry after a failure or a rollback never creates a second Intent or refund.
 */
export const createIntent = (
  stripe: Stripe,
  p: { bookingId: string; paymentId: string; amount: number; currency: string },
) =>
  stripe.paymentIntents.create(
    {
      amount: p.amount,
      currency: p.currency.toLowerCase(),
      metadata: { bookingId: p.bookingId, paymentId: p.paymentId },
      automatic_payment_methods: { enabled: true },
    },
    { idempotencyKey: `intent:${p.bookingId}` },
  );

export const cancelIntent = (stripe: Stripe, intentId: string, paymentId: string) =>
  stripe.paymentIntents.cancel(intentId, {}, { idempotencyKey: `cancel:${paymentId}` });

export const refundIntent = (stripe: Stripe, intentId: string, paymentId: string) =>
  stripe.refunds.create({ payment_intent: intentId }, { idempotencyKey: `refund:${paymentId}` });
