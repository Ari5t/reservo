# Design

## Context

`services/payments` is still a shell from `bootstrap-monorepo`. The local stack already creates the `payments` database and role. What earlier changes left to reuse:

- `booking` is the newest service template: Zod config, Drizzle with `outbox`, the outbox relay, `@reservo/nest-auth`, a problem-details filter, an injected `CLOCK`, a Testcontainers harness with a stub upstream HTTP server, and a `./testing` entry point that the gateway e2e test uses.
- `@reservo/messaging` has `consumeEvents` with an inbox table (Catalog uses it) and `recordEvent`.
- Booking already has `transition()` and the `held → confirmed` move in its transition table; nothing calls it yet.
- `booking.held` v1 carries `price` and `currency`.
- The gateway forwards the raw body bytes and an allow-list of headers (`content-type`, `accept`, `accept-language`, `authorization`, plus `idempotency-key` on idempotent routes).

See proposal.md for scope and the specs for behavior.

## Goals / Non-Goals

**Goals:**

- Saga by choreography: Booking and Payments each react to the other's events; no orchestrator and no synchronous call between them.
- Every Stripe call is safe to repeat, so any failure is handled by "roll back and retry".
- The refund rule is one function of the payment's state, not a sequence of special cases.

**Non-Goals:**

- Reconciling with Stripe for webhooks that never arrive. Stripe retries webhooks for three days; a missed one is visible in the Stripe dashboard.
- Storing card or customer data. Stripe.js collects the card; Payments never sees it.
- Payment UI.

## Decisions

### D1. Same service shape as `booking`

Environment: `PAYMENTS_PORT` (3004), `PAYMENTS_DATABASE_URL`, `RABBITMQ_URL`, `AUTH_JWT_PUBLIC_KEY`, `STRIPE_SECRET_KEY` (must start with `sk_test_`), `STRIPE_WEBHOOK_SECRET` (must start with `whsec_`), optional `STRIPE_API_URL` (tests point it at the stub), `LOG_LEVEL`. Both Stripe values join the pino redaction list and the config error never prints them.

The `stripe` SDK is created once with a pinned `apiVersion`, `maxNetworkRetries: 0` (the consumer's backoff retries instead) and a 10-second timeout.

### D2. Schema

| Table             | Columns                                                                                                                                                                              | Notes                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `payments`        | `id`, `booking_id` (unique), `user_id`, `amount`, `currency`, `status`, `intent_id` (unique, nullable), `client_secret` (nullable), `booking_ended` bool, `created_at`, `updated_at` | `CHECK status IN ('pending','succeeded','failed','cancelled','refunded')` |
| `stripe_events`   | `event_id` text PK, `type`, `processed_at`                                                                                                                                           | Webhook deduplication; Stripe ids are `evt_…`, not UUIDs                  |
| `outbox`, `inbox` | from `@reservo/messaging`                                                                                                                                                            |                                                                           |

`client_secret` is kept so the client can poll without a Stripe call per poll. It is cleared when the payment leaves `pending`, and never logged.

### D3. Creating the Intent on `booking.held`

The consumer handler runs inside the inbox transaction:

1. `INSERT INTO payments (… status 'pending') ON CONFLICT (booking_id) DO NOTHING RETURNING id`. No row → the booking already has a payment row (a redelivery, or the booking ended first, D5): done.
2. `stripe.paymentIntents.create({ amount, currency, metadata: { bookingId, paymentId }, automatic_payment_methods: { enabled: true } }, { idempotencyKey: 'intent:' + bookingId })`.
3. Store `intent_id` and `client_secret`.

If step 2 or 3 fails, the transaction rolls back and the consumer retries with backoff. The idempotency key makes Stripe return the same Intent on the retry, so no orphan Intent appears.

`// shortcut: the transaction stays open during the Stripe call (~300 ms); move the call out with a pending-intent state if throughput ever matters`. Prefetch is 1, so this costs latency, not connections.

_Alternatives:_ creating the Intent synchronously in `POST /bookings`. Rejected: Booking would call Stripe, and the architecture keeps the saga on events.

### D4. Webhook

`POST /payments/webhooks/stripe`, public, no token.

1. Nest runs with `rawBody: true`; the handler passes `req.rawBody` and the `stripe-signature` header to `stripe.webhooks.constructEvent`. Any error → `400`.
2. In one transaction: `INSERT INTO stripe_events … ON CONFLICT DO NOTHING`. No row → duplicate, commit, `200`.
3. Types other than `payment_intent.succeeded` and `payment_intent.payment_failed` → commit, `200`.
4. Find the payment by `intent_id`. None → log and `200`.
5. Apply D5 and commit, then `200 { received: true }`.

A Stripe or database error → `500`, the dedup row rolls back, and Stripe redelivers.

The failure `reason` is `last_payment_error.code` or `message`, cut to 200 characters.

### D5. One state function for the saga

Payment status moves only along:

```text
pending   → succeeded | failed | cancelled
succeeded → refunded
```

`booking_ended` is set by `booking.expired` and `booking.cancelled` and never cleared. After any input, Payments settles the row:

| Input                                   | Row before                        | Action                                                                                         |
| --------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------- |
| `booking.expired` / `booking.cancelled` | none                              | insert `cancelled`, `booking_ended = true`, no Intent (D3 step 1 then skips)                   |
|                                         | `pending`                         | `booking_ended = true`; cancel the Intent → `cancelled`                                        |
|                                         | `succeeded`                       | `booking_ended = true`; refund → `refunded`, `payment.refunded`                                |
|                                         | `failed`, `cancelled`, `refunded` | `booking_ended = true`, nothing else                                                           |
| `payment_intent.succeeded`              | `pending`                         | `succeeded`, `payment.succeeded`; if `booking_ended` → refund → `refunded`, `payment.refunded` |
| `payment_intent.payment_failed`         | `pending`                         | `failed`, `payment.failed`                                                                     |
| either webhook                          | any other                         | nothing                                                                                        |

Stripe calls carry idempotency keys `cancel:<paymentId>` and `refund:<paymentId>`. Cancelling an Intent that Stripe already charged fails with `payment_intent_unexpected_state`: Payments then leaves the row `pending` with `booking_ended = true`, and the `payment_intent.succeeded` webhook that must follow triggers the refund. This covers "payment arrives after expiry" in either order.

A payment that succeeds for an ended booking still records `payment.succeeded` before `payment.refunded`: the event log tells the true story, and Booking ignores it because the booking is no longer `held`.

Rows are read with `SELECT … FOR UPDATE`, so a webhook and a booking event for the same payment never interleave.

### D6. Booking consumes payment events

Booking gets the `inbox` table (new migration) and `consumeEvents` on queue `booking.payment-events` with routing keys `payment.succeeded` and `payment.failed`, the same way Catalog consumes booking events. The handler is two lines over the existing `transition()`:

- `payment.succeeded` → `transition(tx, bookingId, ['held'], 'confirmed', now)`
- `payment.failed` → `transition(tx, bookingId, ['held'], 'cancelled', now)`

`undefined` from `transition()` (booking not `held`) is logged and acknowledged. Confirming an overdue but unswept hold is allowed: no other booking can hold the slot while this one is `held`.

### D7. HTTP surface and gateway

| Route                            | Access | Notes                                                                                      |
| -------------------------------- | ------ | ------------------------------------------------------------------------------------------ |
| `GET /payments?bookingId=`       | client | `paymentJson`                                                                              |
| `POST /payments/webhooks/stripe` | public | `forwardHeaders: ['stripe-signature']`; no request schema in OpenAPI beyond "Stripe event" |

The gateway's `Route` type gains an optional `forwardHeaders`, and `forward()` adds those headers for that route only. The webhook route is subject to the per-IP rate limit like any public route; Stripe's delivery rate is far below it.

**Contracts:** `payment-events.ts` (`paymentSucceededV1`, `paymentFailedV1`, `paymentRefundedV1`, registered in `events`) and `payment-api.ts` (`paymentQuery`, `paymentJson`).

### D8. Testing Stripe without Stripe

- **Stub Stripe server** in Payments' test support: a small HTTP server that the SDK reaches through `STRIPE_API_URL`. It implements create, cancel and refund for Payment Intents with in-memory state, honours `Idempotency-Key`, records every call, and can be told to fail the next call with a status or with `payment_intent_unexpected_state`. All saga integration tests use it.
- **`stripe-mock` contract test:** one integration test runs the official `stripe/stripe-mock` image (pinned tag) and makes Payments' three real calls against it, so request shapes stay valid for Stripe's API. `stripe-mock` is stateless, so it can't drive the saga tests.
- **Webhooks** are built in tests and signed with `stripe.webhooks.generateTestHeaderString` and the test secret.
- **Cross-service:** the gateway e2e test gains Payments with the stub: hold through the gateway → payment appears → signed `payment_intent.succeeded` posted to the gateway's webhook route → booking becomes `confirmed`.

No test calls the real Stripe API, so CI needs no Stripe secret.

### D9. Manual run with real Stripe test mode

The README documents: put your own `sk_test_…` key in `.env`, run `stripe listen --forward-to localhost:3000/payments/webhooks/stripe`, put the `whsec_…` it prints in `.env`, hold a slot, then `stripe payment_intents confirm <intent> --payment-method pm_card_visa` and see the booking confirmed. This needs the user's Stripe account, so it is a documented step, not a task the implementer can run.

## Risks / Trade-offs

- **The webhook is public.** → The signature check runs before anything else, and the body is size-limited by the gateway. Unknown Intents are ignored.
- **The client secret is stored.** → It only lets someone confirm a payment with their own card for this Intent. It is returned only to the booking's owner, cleared on any terminal status, and never logged.
- **Stub drift from the real Stripe API.** → The `stripe-mock` contract test checks request shapes; the README's manual run checks the rest.
- **A transaction stays open during Stripe calls.** → Bounded by the 10-second SDK timeout and prefetch 1 (D3 shortcut).
- **A decline cancels the booking at once**, as the architecture defines. A client who mistypes a card books again. Retry on the same hold can come later with the payment UI.

## Migration Plan

- The `payments` database and role already exist. Run `pnpm --filter @reservo/payments db:migrate` and `pnpm --filter @reservo/booking db:migrate` (Booking's inbox table).
- `.env.example` gains the Payments variables (test placeholders, no real keys) and `PAYMENTS_URL` for the gateway.
- `docs/architecture.md`: Payments also consumes `booking.held` and `booking.expired`.
- Rollback: revert the change. Bookings then stay `held` until they expire, as before.
