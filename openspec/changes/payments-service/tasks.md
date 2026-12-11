# Tasks

## 1. Contracts (`packages/contracts`)

- [x] 1.1 Add `paymentSucceededV1`, `paymentFailedV1` and `paymentRefundedV1` in `src/payment-events.ts`, register them in `events`, and export them; verify with unit tests for the "Payment events v1" scenarios (succeeded parses, failed without `reason`, refund with `amount` 24.5) plus a lowercase currency and a 201-character reason
- [x] 1.2 Add `paymentQuery` (`bookingId` UUID) and `paymentJson` (`clientSecret` optional) in `src/payment-api.ts`; verify with unit tests for a valid query, a missing or malformed `bookingId`, and a response with and without `clientSecret`

## 2. Payments service foundation (`services/payments`)

- [ ] 2.1 Turn the shell into a NestJS 12 app on the `booking` template (Zod config rejecting a non-`sk_test_` key and a missing `whsec_` secret without printing them, pino redaction of both, `rawBody: true`, SWC build, ESM Jest unit and integration configs, `CLOCK`, outbox relay, graceful shutdown, `./testing` entry point); add the `stripe` dependency with a pinned `apiVersion`, `maxNetworkRetries: 0` and a 10-second timeout; verify with config unit tests (live key, missing secret, the error message contains neither value) and an `AppModule` boot test
- [ ] 2.2 Add the Drizzle schema (`payments` with the status check and unique `booking_id` and `intent_id`, `stripe_events`, `outbox`, `inbox`) and the first migration; verify in an integration test that migrating twice is a no-op and a second payment for one booking raises `23505`
- [ ] 2.3 Add the test harness: Postgres and RabbitMQ containers, the stub Stripe server (create, cancel and refund Payment Intents with in-memory state, `Idempotency-Key` replay, call log, programmable failures including `payment_intent_unexpected_state`), a webhook signing helper using `stripe.webhooks.generateTestHeaderString`, `startApp` with a movable clock, token helper, `resetDb`; verify with a smoke integration test that boots the app and gets `401` from `GET /payments` without a token

## 3. Intents and the client read

- [ ] 3.1 Implement the `booking.held` handler (insert-first `ON CONFLICT DO NOTHING`, create the Intent with key `intent:<bookingId>`, store `intent_id` and `client_secret`) and start `consumeEvents` on `payments.booking-events` for `booking.held`, `booking.expired` and `booking.cancelled`; verify with integration tests for "Hold gets an Intent", "Redelivered hold" (one payment, one idempotency key in the stub's log) and "Stripe unavailable" (no row after a stub `500`, one payment after the retry)
- [ ] 3.2 Implement `GET /payments?bookingId=` (client role, own payment only, `clientSecret` only while `pending`); verify with integration tests for every "Client reads their payment" scenario and `400` on a bad `bookingId`

## 4. Webhook and the saga state function

- [ ] 4.1 Implement the payment state function from design D5 as a pure function (input, row → new row, events to record, Stripe call to make); verify with unit tests covering every row of the D5 table, including cancel failing with `payment_intent_unexpected_state`
- [ ] 4.2 Implement `POST /payments/webhooks/stripe` (signature check on the raw body, `stripe_events` dedup in the same transaction, unhandled types and unknown Intents ignored, D5 applied under `FOR UPDATE`, `500` and rollback on failure); verify with integration tests for "Forged event", "Same event twice", "Unhandled type", "Card accepted" and "Card declined"
- [ ] 4.3 Implement the `booking.expired` and `booking.cancelled` handlers through the D5 function (cancel with key `cancel:<paymentId>`, refund with key `refund:<paymentId>`); verify with integration tests for "Hold expires unpaid", "End arrives before the hold", "Payment after expiry" (cancel rejected as already charged, then the webhook refunds), "Client cancels a confirmed booking" and "Refund already done"

## 5. Booking consumes payment events (`services/booking`)

- [ ] 5.1 Add the `inbox` table with a new migration, and a consumer on `booking.payment-events` for `payment.succeeded` (`held → confirmed`) and `payment.failed` (`held → cancelled`) over the existing `transition()`; verify with integration tests for "Paid in time", "Paid after expiry", "Redelivered payment" and "Card declined" (the slot can be booked again afterwards)

## 6. Gateway and API client

- [ ] 6.1 Add optional `forwardHeaders` to the gateway's `Route` and forward them in `forward()` for that route only; verify with a gateway integration test for both "Route-specific request headers" scenarios, checking that the forwarded body bytes are identical
- [ ] 6.2 Add the `payments` upstream, `PAYMENTS_URL`, and the two Payments routes (`GET /payments` client only; the webhook public with `forwardHeaders: ['stripe-signature']`); regenerate the OpenAPI file and `packages/api-client`; verify with the route, OpenAPI and client sync tests
- [ ] 6.3 Extend the gateway e2e test with Payments and the stub Stripe: hold a seeded slot through the gateway, wait for the payment, post a signed `payment_intent.succeeded` to the gateway's webhook route, and see the booking `confirmed`; verify with `pnpm --filter @reservo/gateway test:integration`

## 7. Stripe contract check

- [ ] 7.1 Add an integration test that runs `stripe/stripe-mock` (pinned tag) and sends Payments' real create, cancel and refund calls through the same Stripe client code; verify with `pnpm --filter @reservo/payments test:integration`

## 8. Docs and verification

- [ ] 8.1 Write ADR 0009 (choreographed saga, the D5 state function and refund rule, stub Stripe plus `stripe-mock`), update `docs/architecture.md` (Payments also consumes `booking.held` and `booking.expired`), add Payments to `README.md` with the manual Stripe test-mode run from design D9, and add the Payments variables to `.env.example` with placeholder values only; verify every README command that needs no Stripe account runs as written
- [ ] 8.2 From a clean checkout: `pnpm install --frozen-lockfile`, lint, typecheck, format check, `pnpm test`, `pnpm test:integration`; then run Auth, Catalog, Booking, Payments (stub Stripe via `STRIPE_API_URL`) and the gateway locally, hold a slot, post a signed success webhook, and see the booking confirmed; report that the real-Stripe run in the README was not executed

## Workflow follow-up

- Review the implementer's commits against this file and the specs, run the tests, then archive on this branch (check `payments-service` in `openspec/roadmap.md` in the archive commit) and open the PR.
- The user runs the README's real Stripe test-mode flow with their own test keys.
