import Stripe from 'stripe';
import type { PaymentsConfig } from '../config.js';

/** Pinned: Stripe's response shapes change with the API version, never silently. */
export const STRIPE_API_VERSION = '2026-11-18.endive';

/** `maxNetworkRetries: 0`: the event consumer's backoff retries, with the same idempotency keys. */
export function createStripe(config: PaymentsConfig): Stripe {
  const api = config.STRIPE_API_URL ? new URL(config.STRIPE_API_URL) : undefined;
  return new Stripe(config.STRIPE_SECRET_KEY, {
    apiVersion: STRIPE_API_VERSION,
    maxNetworkRetries: 0,
    timeout: 10_000,
    ...(api && {
      host: api.hostname,
      port: Number(api.port || (api.protocol === 'https:' ? 443 : 80)),
      protocol: api.protocol === 'https:' ? ('https' as const) : ('http' as const),
    }),
  });
}

/** Stripe refuses to cancel an Intent that already left a cancellable state (for example charged). */
export const isUnexpectedState = (error: unknown): boolean =>
  (error as { code?: unknown } | null)?.code === 'payment_intent_unexpected_state';
