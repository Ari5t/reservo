# Tasks

## 1. Contracts (`packages/contracts`)

- [x] 1.1 Add `price` (non-negative integer) and `currency` (`/^[A-Z]{3}$/`) to `bookingHeldV1`, and update every `booking.held` fixture in `packages/contracts` and `services/catalog` tests; verify with unit tests for the event-contracts scenarios in this change (held parses, no `holdExpiresAt`, no `price`, `price` 24.5, currency `eur`, inverted period, offset timestamp) and a green `pnpm --filter @reservo/catalog test`
- [x] 1.2 Add `src/booking-api.ts` with `bookingCreateDto` (strict, UUIDs, `startsAt` with offset), `bookingListQuery` (`limit` 1–50, `cursor`), `bookingJson` and `bookingListJson`, and export them; verify with unit tests for a valid body, missing `startsAt`, a timestamp without offset, an extra field, and `limit` 0 and 51

## 2. Shared token guard (`packages/nest-auth`)

- [x] 2.1 Create `@reservo/nest-auth` with `BearerAuthGuard`, `Roles`, `AuthenticatedRequest` and an `AUTH_PUBLIC_KEY` injection token, moved from `services/catalog/src/auth`; move Catalog's guard unit tests with it; verify with `pnpm --filter @reservo/nest-auth test` (missing, expired, wrong-key, wrong-audience, unknown-role token → 401; client on an owner route → 403)
- [x] 2.2 Switch Catalog to the package (provide `AUTH_PUBLIC_KEY` from its config, delete `src/auth`); verify with Catalog's existing integration tests for `401` and `403` passing unchanged

## 3. Booking service foundation (`services/booking`)

- [x] 3.1 Turn the shell into a NestJS 12 app on the `catalog` template (Zod config with `ConfigError`, pino redaction, SWC build, ESM Jest unit and integration configs, `dev`/`build`/`start`/`db:*` scripts, injected `CLOCK`, graceful shutdown, outbox relay); verify with a config unit test and an `AppModule` boot test
- [x] 3.2 Add the Drizzle schema (`tstzrange` copied with its `shortcut:` comment, `bookings` with the status check, exclusion constraint, `UNIQUE (user_id, idempotency_key)`, list index, partial hold index; `outbox`) and the first migration with `btree_gist`; verify in an integration test that migrating twice is a no-op, two overlapping `held` rows on one resource raise `23P01`, and an overlapping `cancelled` row does not
- [x] 3.3 Add the test harness (Postgres and RabbitMQ containers, a stub Catalog HTTP server with programmable answers, `startApp` with a movable clock, test key pair and token helper, `resetDb`); verify with a smoke integration test that boots the app and gets `401` from `GET /bookings` without a token

## 4. Holding a slot

- [ ] 4.1 Implement the Catalog client (date window around `startsAt`, exact-instant match, 2-second timeout, the D4 answer table); verify with unit tests against a fake fetch for a match, no match, 404, 400, 500, network error and timeout
- [ ] 4.2 Implement `POST /bookings` (required `Idempotency-Key`, request hash, idempotent lookup and `23505` race, expiring overlapping overdue holds, insert with `booking.held`, `23P01` → `409 slot-unavailable`, client role only); verify with unit tests for the request hash and integration tests for every scenario of the "Hold a slot", "No overlapping active bookings" (including 50 concurrent posts → exactly one `201`), "Overdue holds do not block a slot" and "Idempotent creation" requirements, plus "Rejected booking records nothing"

## 5. Lifecycle

- [ ] 5.1 Implement the transition table and `transition()` (conditional update plus event in one transaction); verify with unit tests for every allowed and refused transition
- [ ] 5.2 Implement `POST /bookings/:id/cancel`; verify with integration tests for cancel a hold, cancel twice (one event), cancel expired (`409`), another user's (`404`), and concurrent cancel and expiry (one transition, one event)
- [ ] 5.3 Implement the expiry worker (10-second tick, `SKIP LOCKED` batches of 100, no overlapping ticks, stops on shutdown); verify with integration tests that a hold is expired with one `booking.expired` after the clock moves past it, and that two workers over 20 overdue holds record exactly 20 events

## 6. Reads

- [ ] 6.1 Implement `GET /bookings` (newest first, keyset cursor) and `GET /bookings/:id`; verify with unit tests for the cursor and integration tests for privacy, paging over 3 bookings, unknown id and another user's id

## 7. Gateway and API client

- [ ] 7.1 Forward `Idempotency-Key` to the upstream on idempotent routes only; verify with a gateway integration test for both scenarios of "Idempotency key reaches the upstream"
- [ ] 7.2 Add the `booking` upstream, `BOOKING_URL` and the four Booking routes (client only, `POST /bookings` idempotent, schemas from `@reservo/contracts`); regenerate the OpenAPI file and `packages/api-client`; verify with the route, OpenAPI and client sync tests and an integration test that an owner token gets `403` on `POST /bookings` without reaching Booking
- [ ] 7.3 Extend the gateway e2e test with Booking and Catalog: hold a seeded slot through the gateway, then Catalog's availability no longer lists it ("Catalog sees the hold"); verify with `pnpm --filter @reservo/gateway test:integration`

## 8. Docs and verification

- [ ] 8.1 Write ADR 0008 (slot validation through Catalog's public API, the constraint decides races, overdue holds expired on insert), add Booking to `README.md` and `.env.example`; verify every new README command runs as written
- [ ] 8.2 From a clean checkout: `pnpm install --frozen-lockfile`, lint, typecheck, format check, `pnpm test` with Docker stopped, `pnpm test:integration`; then run Auth, Catalog, Booking and the gateway locally, seed Catalog, hold and cancel a slot through the gateway

## Workflow follow-up

- Review the implementer's commits against this file and the specs, run the tests, then archive on this branch (check `booking-service` in `openspec/roadmap.md` in the archive commit) and open the PR.
