# Tasks

## 1. Contracts (`packages/contracts`)

- [x] 1.1 Add `venueUpdatedV1` and `bookingHeldV1`, `bookingConfirmedV1`, `bookingCancelledV1` and `bookingExpiredV1` (UTC-only timestamps, `endsAt` after `startsAt`), and register them in `events`; verify with unit tests for every event-contracts scenario in this change (valid parse, revision 0, missing `holdExpiresAt`, inverted period, offset timestamp)
- [x] 1.2 Add the Catalog HTTP schemas in `src/catalog.ts`: venue, resource and service create/update DTOs (strict, IANA time zone, ISO 4217 currency, integer minor units, minutes 5–1440, `attributes` object), opening hours (non-overlapping, `00:00–24:00`), exception, pricing rule, availability query (max 14 days, `to` not before `from`) and the response shapes; verify with unit tests for each validation scenario in the venue-catalog and slot-availability specs

## 2. Inbox and consumer (`packages/messaging`)

- [x] 2.1 Add the Drizzle `inbox` table and its DDL for test support, and export them; verify drizzle-kit generates the expected SQL from a scratch schema
- [x] 2.2 Implement `consumeEvents` (durable queue with dead-letter exchange, `<queue>.dlq`, bindings, prefetch 1, `parseEvent` validation, inbox insert and handler in one transaction, `afterCommit` hook, ack after commit, nack to DLQ on invalid input, requeue with backoff on failure, reconnect, `stop()`); verify the per-message decision logic with unit tests against fake channel and DB ports
- [x] 2.3 Add integration tests (Postgres and RabbitMQ containers) for the event-inbox scenarios: an event published while the consumer is stopped is processed after it starts, a redelivered event is applied once, a handler failure leaves nothing stored and the event is processed later, and an invalid message lands in the DLQ while the next one is processed; verify with `pnpm --filter @reservo/messaging test:integration`

## 3. Catalog service foundation (`services/catalog`)

- [ ] 3.1 Turn the shell into a NestJS 12 app on the `auth` template (config schema with `ConfigError`, pino redaction, SWC build, ESM Jest unit and integration configs, `dev`/`build`/`start`/`db:*` scripts, graceful shutdown); verify with a config unit test and an `AppModule` boot test
- [ ] 3.2 Add the Drizzle schema with `int4range` and `tstzrange` custom types, the `btree_gist` extension, the pricing exclusion constraint, the `NULLS NOT DISTINCT` exception key and the busy-interval GiST index; generate the first migration and add `runMigrations`; verify that migrating twice is a no-op and that two overlapping `pricing_rule_days` rows raise `23P01`, in an integration test
- [ ] 3.3 Add the test harness (Postgres, Redis and RabbitMQ containers, `startApp` with a fixed clock, test key pair and token helper, `resetDb`); verify with a smoke integration test that boots the app and gets `200` from `GET /venues`
- [ ] 3.4 Add `BearerAuthGuard` and the `@Roles` decorator (EdDSA via `jose`, issuer, audience, `accessClaims`); verify with unit tests for a missing, expired, wrong-key and wrong-role token

## 4. Slot calculation (pure)

- [ ] 4.1 Implement the opening-interval resolver (regular hours, venue exception, resource exception, venue closure wins) and the slot grid in elapsed time with `@internationalized/date`; verify with unit tests for the grid, split hours, closure, special hours, today with a fixed `now`, spring forward and fall back in `Europe/Warsaw`
- [ ] 4.2 Add busy-time filtering (half-open overlap, held counts only until `holdExpiresAt`); verify with unit tests for the confirmed-booking, touching-boundary and expired-hold scenarios
- [ ] 4.3 Implement per-minute pricing with integer half-up rounding; verify with unit tests for every slot-price scenario (off-peak, crossing in, starting at the boundary, crossing out, weekend) plus a rounding case and a DST-day peak window

## 5. Venue management

- [ ] 5.1 Implement `VenueChanges.apply` (ownership `FOR UPDATE`, revision bump, `venue.updated` in the same transaction, cache invalidation after commit) and venue create/update/archive plus the owner reads; verify with integration tests: create sets the owner and revision 1 with one event, another owner gets `404`, a client gets `403`, no token gets `401`, a `400` records no event
- [ ] 5.2 Add resource and service endpoints (create, update, archive, service-to-resource links within the venue); verify with integration tests for attributes kept as sent, a service on another venue's resource returning `400`, and an archived court disappearing from public reads and staying visible to its owner
- [ ] 5.3 Add opening hours (`PUT`, replaced as a whole), exceptions (add and delete, `409` on a second one for the same date and target) and pricing rules (add and delete, `409` from the exclusion constraint); verify with integration tests for split days, overlaps, past-midnight hours, holiday closure, court maintenance and overlapping rules
- [ ] 5.4 Add the public list (category filter, keyset pagination) and venue read with no owner id; verify with integration tests for read, unknown, archived and paging

## 6. Busy-time projection and availability

- [ ] 6.1 Implement the busy-interval projection handler (rank-based upsert, final cancelled and expired) and start `consumeEvents` on `catalog.booking-events` with cache invalidation in `afterCommit`; verify the rank rules with unit tests and out-of-order and duplicate delivery with an integration test
- [ ] 6.2 Implement `GET /venues/:venueId/availability` (404 rules, busy-interval query, calculator, response with offsets) and the Redis cache (version key, 30 s TTL, past slots filtered on hit, 200 ms timeout, fail open); verify with integration tests for a one-day request, a range that is too long and a resource the service does not use
- [ ] 6.3 Add the cache integration tests from the slot-availability spec: `booking.confirmed` published to `reservo.events` removes a cached slot on the next request, `booking.cancelled` brings it back, an owner closure empties a cached date, and the endpoint answers correctly with Redis stopped

## 7. Gateway and API client

- [ ] 7.1 Add the `catalog` upstream, `CATALOG_URL`, and all Catalog routes with their access rules, idempotent creates and schemas from `@reservo/contracts`; regenerate the committed OpenAPI file and `packages/api-client`; verify with the gateway's route, OpenAPI and client sync tests, and an integration test that a `client` token gets `403` on `POST /venues` without reaching Catalog

## 8. Seed

- [ ] 8.1 Implement `db:seed` (owner id via Auth login and `GET /auth/me`, three venues with fixed ids, two time zones, hours, a closure, peak rules, `venue.updated` per new venue); verify with an integration test that seeds twice against a stub Auth and finds three venues, each with free slots in the coming week

## 9. Docs and verification

- [ ] 9.1 Write ADR 0004 (slot calculation: time zones, DST, start step, per-minute pricing) and ADR 0005 (busy-time projection, inbox and dead-lettering), update the Catalog row in `docs/architecture.md` (also consumes `booking.held` and `booking.expired`), and add Catalog to `README.md` and `.env.example`; verify every command in the README runs as written
- [ ] 9.2 From a fresh clone: `pnpm install --frozen-lockfile`, lint, typecheck, format check, `pnpm test` with Docker stopped, and `pnpm test:integration`; then run Auth, Catalog and the gateway locally, seed, and fetch availability for a seeded venue through the gateway

## Workflow follow-up

- Open a PR from `catalog-availability`, then verify and archive the change on its own branch.
