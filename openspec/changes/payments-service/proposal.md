# Proposal

## Why

A held booking can't become confirmed yet: nothing takes the money. Payments closes the booking saga: it creates a Stripe Payment Intent for each hold, learns the result from Stripe's webhook, and drives Booking to `confirmed` or `cancelled`. It also undoes money that arrived for a slot the client no longer holds. After this change the whole booking flow of phase 1 works end to end in Stripe test mode.

**Phase:** 1 (Booking core).
**Services touched:** `payments`, implemented for real; `booking`, which starts consuming payment events; `gateway`, which gains the Payments routes. Shared packages: `packages/contracts` (payment events and DTOs).

## What Changes

- `services/payments` becomes a NestJS service with its own Postgres database (`payments`, already created by the local stack), on the same template as `booking`.
- **Payment Intents:** on `booking.held`, Payments creates a Stripe Payment Intent for the booking's price and currency, with the booking id as Stripe idempotency key, and stores one payment per booking.
- **Client endpoint:** `GET /payments?bookingId=` returns the caller's payment with the Intent's `clientSecret`, so the frontend can confirm the card with Stripe.js. It is `404` until the Intent exists; the client polls.
- **Webhook:** `POST /payments/webhooks/stripe` verifies Stripe's signature on the raw body, skips events it has already seen by `event.id`, and on `payment_intent.succeeded` or `payment_intent.payment_failed` records the result and publishes `payment.succeeded` or `payment.failed`.
- **Saga in Booking:** Booking consumes `payment.succeeded` (`held → confirmed`, `booking.confirmed`) and `payment.failed` (`held → cancelled`, `booking.cancelled`). A payment for a booking that is no longer `held` changes nothing in Booking.
- **Compensations in Payments**, from `booking.expired` and `booking.cancelled`:
  - the booking ended before payment → Payments cancels the Intent;
  - the payment succeeded and the booking is (or becomes) `expired` or `cancelled` → Payments refunds in full and publishes `payment.refunded`. The rule holds whichever event arrives first.
- **Test mode only:** Payments refuses to start with a key that is not `sk_test_…`.
- **Contracts:** `payment.succeeded`, `payment.failed` and `payment.refunded` v1; the payment response schema.
- **Gateway:** `payments` upstream, `PAYMENTS_URL`, the two routes, and the `Stripe-Signature` header forwarded on the webhook route only. OpenAPI file and API client regenerated.
- ADR 0009: saga choreography between Booking and Payments, the refund rule, and testing against `stripe-mock`.

**Out of scope:** cancellation policies and partial refunds (every refund is full); a retry of a declined card on the same hold (a decline cancels the booking, as the architecture defines); Stripe Connect and payouts to venue owners; `payment.*` emails (`notifications-minimal`); the payment UI (`web-booking-flow`); a Docker image for Payments.

## Capabilities

### New Capabilities

- `payment-processing`: Payment Intents for held bookings, the client's payment read, Stripe webhook verification and deduplication, the payment events, and the compensations (Intent cancellation and full refunds) when a booking ends without being paid for.

### Modified Capabilities

- `booking-lifecycle`: Booking confirms or cancels a held booking from payment events.
- `event-contracts`: adds `payment.succeeded`, `payment.failed` and `payment.refunded` v1.
- `api-gateway`: a route can forward named extra request headers (the webhook's `Stripe-Signature`).

## Impact

- **Code:** `services/payments` (new NestJS app, Drizzle schema and migration, Stripe client, webhook, consumers); `services/booking` (payment-event consumer and inbox table); `packages/contracts`; `services/gateway` (routes, `PAYMENTS_URL`, per-route headers, OpenAPI file); `packages/api-client`; `.env.example`; `README.md`; `docs/adr/`.
- **APIs:** new `GET /payments` and `POST /payments/webhooks/stripe` on the gateway. No existing route changes.
- **Dependencies:** `stripe` (official Node SDK) in Payments; `stripe/stripe-mock` as a test container. No paid service: Stripe test mode is free.
- **Systems:** Payments connects to its own Postgres database, to RabbitMQ (queue `payments.booking-events`) and to Stripe's API. Booking gets queue `booking.payment-events`. A manual end-to-end run needs the user's Stripe test keys and the Stripe CLI to forward webhooks.
