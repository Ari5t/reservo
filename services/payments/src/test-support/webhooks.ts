import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import { TEST_WEBHOOK_SECRET } from './config.js';

export interface SignedWebhook {
  /** The exact bytes to POST; the signature covers them. */
  body: string;
  signature: string;
}

/** A Stripe event for a Payment Intent; `id` repeats a delivery. */
export function intentEvent(
  type: string,
  intentId: string,
  options: { id?: string; error?: { code?: string; message?: string } } = {},
) {
  return {
    id: options.id ?? `evt_${randomUUID()}`,
    object: 'event',
    type,
    data: {
      object: {
        id: intentId,
        object: 'payment_intent',
        ...(options.error && { last_payment_error: options.error }),
      },
    },
  };
}

/** Signs an event the way Stripe does, with the test webhook secret unless told otherwise. */
export function signWebhook(event: unknown, secret = TEST_WEBHOOK_SECRET): SignedWebhook {
  const body = JSON.stringify(event);
  const signature = new Stripe('sk_test_placeholder').webhooks.generateTestHeaderString({
    payload: body,
    secret,
  });
  return { body, signature };
}
