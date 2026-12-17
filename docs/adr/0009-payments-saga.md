# ADR 0009: Choreographed payment saga, one state function, Stripe stub plus stripe-mock

- Status: accepted
- Date: 2026-12-11
- Change: `openspec/changes/payments-service`

## Context

A held booking becomes `confirmed` only when the money arrives. Money can also arrive late (after the hold expired), fail, or have to be given back when a confirmed booking is cancelled. Booking and Payments each own a database and must not call each other in chains. Stripe delivers webhooks at least once and in no promised order, and no automated test may call the real Stripe API.

## Decision

1. **Choreography, no orchestrator.** Payments consumes `booking.held`, `booking.expired` and `booking.cancelled`; Booking consumes `payment.succeeded` and `payment.failed`. Each side reacts to the other's events and writes its own state and its own events in one transaction (outbox). There is no synchronous call between them.
2. **One state function.** A payment moves only `pending -> succeeded | failed | cancelled` and `succeeded -> refunded`. The flag `booking_ended` is set when the booking expired or was cancelled and is never cleared. After every input (a booking event or a Stripe webhook), `decide(row, input)` returns the new state, the events to record and the Stripe call to make. The refund rule is therefore one statement: a payment that is `succeeded` while `booking_ended` is set is refunded in full, whichever of the two arrived first.
3. **Cancel versus charge race.** Cancelling an Intent that Stripe already charged fails with `payment_intent_unexpected_state`. Payments then keeps the row `pending` with `booking_ended` set; the `payment_intent.succeeded` webhook that must follow records `payment.succeeded` and refunds. The log tells the true story, and Booking ignores `payment.succeeded` for a booking that is no longer `held`.
4. **Every Stripe call is repeatable.** Idempotency keys `intent:<bookingId>`, `cancel:<paymentId>` and `refund:<paymentId>`, and `maxNetworkRetries: 0`. The consumer's backoff retries by rolling the transaction back and running it again; Stripe returns the same Intent or refund.
5. **Webhooks.** The signature is checked on the raw body before anything else. Stripe event ids go in a `stripe_events` table in the same transaction as the effect, so a failure rolls the dedup row back and Stripe's redelivery works. The Messaging inbox cannot hold them: its key is a UUID and Stripe ids are `evt_...`.
6. **A booking that ends before its `booking.held` arrives** leaves a `cancelled` row without user, amount or Intent (those columns are nullable for that reason). The later `booking.held` finds the row and creates nothing.
7. **Test mode only.** Payments refuses to start without an `sk_test_` key.
8. **Testing without Stripe.** Saga tests run against a small in-memory stub of the three Intent calls (idempotency replay, call log, programmable failures). One test sends the same calls, through the same code, to Stripe's `stripe/stripe-mock` image (pinned tag), which validates request shapes against Stripe's OpenAPI spec. The stub cannot drift silently on request shape; response behaviour is checked by the manual test-mode run in the README.

## Consequences

- The Stripe call runs inside the database transaction (about 300 ms, bounded by a 10-second timeout, one message at a time). Moving it out needs a "creating" state; not worth it before throughput matters.
- A decline cancels the booking at once, as the architecture defines. Retrying a card on the same hold needs a new state and comes with the payment UI.
- A webhook Stripe never delivers leaves a booking `held` until it expires (and the Intent cancelled). Stripe retries for three days; no reconciliation job is built.
- A free booking (price 0) cannot create an Intent: Stripe's minimum amount applies. The consumer would retry it. Catalog has no free prices today.
- **Alternatives rejected:**
  - Booking creating the Intent in `POST /bookings`: Booking would depend on Stripe, and the architecture keeps the saga on events.
  - An orchestrator service or saga table: two participants and four events do not need one.
  - `stripe-mock` for all saga tests: it is stateless, so it cannot drive a flow that depends on earlier calls.
