# Design

## Context

`services/catalog` is still a shell from `bootstrap-monorepo`. The local stack already creates the `catalog` database and role, and Redis and RabbitMQ are running. Earlier changes left patterns to reuse:

- `auth` is the template for a NestJS 12 service: Express, Zod DTOs through `ZodValidationPipe`, `nestjs-pino` with redaction, Drizzle with SQL migrations, Jest in native ESM mode, and a Testcontainers harness.
- `packages/messaging` has the outbox writer and relay. The inbox was deferred to the first consumer, which is this change.
- `packages/contracts` holds event schemas and the shared HTTP DTOs that the gateway's OpenAPI document is generated from.
- The gateway forwards the `Authorization` header unchanged and adds no identity headers. Upstreams verify the token themselves.

The user chose three things for this change:

- **Busy time:** a local projection of `booking.held`, `booking.confirmed`, `booking.cancelled` and `booking.expired`.
- **Pricing:** per-minute pro-rating across peak boundaries.
- **Slot starts:** a per-service start step, aligned to the start of opening hours.

See proposal.md for scope and the specs for behavior.

## Goals / Non-Goals

**Goals:**

- Slot calculation is a pure function: data plus `now` in, slots out. Every spec scenario about the grid, DST, busy time and price is a unit test against it.
- Inbox and consumer live in `packages/messaging` in a shape that Booking, Payments and Notifications can reuse without changes.
- One path for every owner change: ownership check, change, revision bump, `venue.updated`, cache invalidation.

**Non-Goals:**

- Search and filtering beyond category, and geo queries.
- Replaying the busy-time projection from history. Booking doesn't exist yet, so there is nothing to replay.
- Cleaning up old busy intervals. Rows are small; cleanup arrives when volume justifies it.
- A Docker image for Catalog.

## Decisions

### D1. Same service shape as `auth`

Catalog copies `auth`'s module layout and tooling: config validated by Zod at startup, `DatabaseModule`, an outbox relay service with its own small pool, a pino redaction list, and a Jest ESM setup with a unit config and an integration config.

New environment variables: `CATALOG_PORT` (3002), `CATALOG_DATABASE_URL`, `REDIS_URL`, `RABBITMQ_URL`, `AUTH_JWT_PUBLIC_KEY`, `LOG_LEVEL`, and for the seed `AUTH_URL` and `SEED_OWNER_PASSWORD`.

_Alternatives:_ a lighter framework for a read-heavy service. Rejected, because two service styles cost more than they save.

### D2. Catalog verifies tokens itself

A `BearerAuthGuard` verifies the EdDSA token with `jose`, the public key, and `JWT_ISSUER`, `JWT_AUDIENCE` and `accessClaims` from `@reservo/contracts`. A `@Roles('owner')` decorator restricts a route. Ownership is checked in the database, not in the guard (D5).

This is the third copy of about 25 lines, after the gateway and `auth`. `// shortcut: duplicated verifier, extract to a shared package when Booking needs it too`.

_Alternatives:_

- Trusting the gateway. Rejected: the gateway design says upstreams trust nothing they didn't verify.
- A new shared package now. Rejected for now: three call sites, each small; a fourth makes the shape clear.

### D3. Schema

All ids are UUIDs, all money is `integer` minor units, and all times of day are minutes after local midnight (`0–1440`).

| Table                 | Columns (besides `id`)                                                                                                                                 | Notes                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `venues`              | `owner_id`, `name`, `category` (text), `time_zone`, `currency` (char 3), `attributes` jsonb, `revision` int, `archived_at`, `created_at`, `updated_at` | Time zone validated against `Intl.supportedValuesOf('timeZone')`                                     |
| `resources`           | `venue_id`, `name`, `attributes` jsonb, `archived_at`                                                                                                  |                                                                                                      |
| `services`            | `venue_id`, `name`, `duration_min`, `step_min`, `capacity`, `base_price`, `archived_at`                                                                |                                                                                                      |
| `service_resources`   | `service_id`, `resource_id`                                                                                                                            | Primary key on both columns                                                                          |
| `opening_hours`       | `venue_id`, `weekday` (1 = Monday … 7), `start_min`, `end_min`                                                                                         | Replaced as a whole; overlaps rejected by the DTO                                                    |
| `schedule_exceptions` | `venue_id`, `resource_id` (nullable), `date`, `closed` bool, `intervals` jsonb                                                                         | Unique `(venue_id, resource_id, date)` `NULLS NOT DISTINCT`; a second one for the same date is `409` |
| `pricing_rules`       | `service_id`, `weekdays` smallint[], `start_min`, `end_min`, `price`                                                                                   |                                                                                                      |
| `pricing_rule_days`   | `rule_id`, `service_id`, `weekday`, `minutes` int4range                                                                                                | One row per weekday; `EXCLUDE USING gist (service_id WITH =, weekday WITH =, minutes WITH &&)`       |
| `busy_intervals`      | `booking_id` (PK), `venue_id`, `resource_id`, `period` tstzrange, `status`, `hold_expires_at`, `updated_at`                                            | GiST index on `(resource_id, period)`                                                                |
| `outbox`, `inbox`     | from `@reservo/messaging`                                                                                                                              |                                                                                                      |

The pricing overlap is rejected by the database, as the architecture does for bookings: error `23P01` maps to `409`. A race between two owner requests therefore can't leave overlapping rules.

`int4range` and `tstzrange` get small Drizzle custom types. They are the first custom types in the repo, and Booking will reuse `tstzrange`.

_Alternatives:_

- Times of day as `time`. Rejected: `24:00` and range arithmetic are awkward in `time`.
- Overlap checks in code only. Rejected: they race.

### D4. Time and DST with `@internationalized/date`

The calculator works in elapsed time between instants and converts to local time only at the edges.

1. For each local date in the range, find the opening intervals: the regular hours for its weekday, replaced by a venue exception for that date, then by a resource exception for that date, unless the venue is closed that day.
2. Convert each interval's local start and end to instants with `toZoned(…, timeZone, 'compatible')`. `24:00` is the next date at `00:00`. A start inside a spring-forward gap moves to the first valid instant, and an ambiguous fall-back time takes the earlier offset, so a venue open from `00:00` gets both `02:00` slots.
3. Slot starts are `intervalStart + k × step` while `start + duration ≤ intervalEnd`. All of it is arithmetic on epoch milliseconds, so a 23- or 25-hour day falls out naturally.
4. Drop slots with `start ≤ now`, and those overlapping a busy interval (half-open comparison).
5. Format `start` and `end` with the offset in force at each instant.

`@internationalized/date` uses the runtime's `Intl` time-zone data. Node 24 ships full ICU, and React Aria in `apps/web` uses the same library, so the two sides agree on calendar rules.

_Alternatives:_

- `Temporal`. Not available in Node 24 without a flag, and its polyfill is larger.
- Luxon or `date-fns-tz`. They work, but would be a second date library in the repo.

### D5. Pricing by the minute, in integers

For each minute of a slot, the calculator finds the local weekday and minute of day, then the matching rule's price or the base price. It adds up those prices as integers. The slot price is that sum divided by the duration, rounded half up with integer math: `floor((2·sum + duration) / (2·duration))`. That's exact, with no floating point.

A 90-minute slot costs 90 lookups. A 14-day request over 6 courts produces at most about 4,000 slots, so roughly 360,000 cheap operations. That's acceptable, and the cache absorbs repeats. `// shortcut: per-minute loop, switch to boundary segments if profiling shows it`.

_Alternatives:_ walking only the boundary segments. Faster, but more code and more edge cases, for a gain nobody needs yet.

### D6. One path for owner changes

`VenueChanges.apply(ownerId, venueId, fn)` does the following, and every management endpoint goes through it:

1. Open a transaction.
2. Run `SELECT … FROM venues WHERE id = $1 AND owner_id = $2 FOR UPDATE`. No row means `404`.
3. Run `fn(tx)`.
4. Run `UPDATE venues SET revision = revision + 1`.
5. Run `recordEvent(tx, venue.updated{venueId, revision})`.
6. Commit.
7. Invalidate the venue's cache (D8).

The row lock serializes changes to one venue, so revisions are gapless and in order. Creating a venue inserts it at revision 1 and records the event in the same transaction.

### D7. Inbox and consumer in `@reservo/messaging`

New exports:

- **`inbox` table:** `event_id` (PK), `type`, `processed_at`.
- **`consumeEvents({ url, queue, routingKeys, pool, handle, logger })`.** At startup it declares:
  - the durable queue, bound to `reservo.events` for each routing key, with `x-dead-letter-exchange: reservo.dead-letter`;
  - a durable dead-letter queue `<queue>.dlq`, bound to that exchange.

For each message the consumer does the following:

1. Parse the JSON and validate it with `parseEvent` from `@reservo/contracts`. On failure, `nack(requeue = false)`, which moves the message to the DLQ, and log its message id and the reason.
2. In one transaction, run `INSERT INTO inbox … ON CONFLICT DO NOTHING`. If no row was inserted, the event is a duplicate: commit and ack. Otherwise run `handle(tx, event)` and commit.
3. After the commit, run an optional `afterCommit(event)` hook (cache invalidation), then ack.
4. If the transaction fails, `nack(requeue = true)` after a backoff of up to 30 seconds. The consumer then reconnects on a channel or connection error, the same way the relay does.

Prefetch is 1, so events are processed one at a time in delivery order. `// shortcut: prefetch 1, raise it with per-resource ordering if throughput ever matters`.

Catalog's queue is `catalog.booking-events` with the four `booking.*` routing keys.

_Alternatives:_

- Retrying invalid messages. Rejected: a schema error doesn't fix itself, and a retry loop blocks the queue.
- A separate retry queue with TTL. More moving parts than the backoff gives us now.

### D8. Busy-time projection and cache

**Projection.** Each booking status has a rank: `held` = 1, `confirmed` = 2, `cancelled` and `expired` = 3.

- An event inserts the booking's row, or updates it only when its rank is higher than the stored rank. `cancelled` and `expired` are therefore final, and a late `held` cannot downgrade `confirmed`.
- The busy query is `status = 'confirmed' OR (status = 'held' AND hold_expires_at > now)`, using the same `now` as the calculator.

**Cache.**

- The cache key is `catalog:avail:{venueId}:{version}:{serviceId}|{from}|{to}|{resourceId}` (empty `resourceId` for all), with a 30-second TTL. `version` is read from `catalog:avail-ver:{venueId}`.
- Invalidating is a single `INCR` of that version key. Booking events carry `venueId`, so a booking event and an owner change invalidate in the same way. Stale keys simply age out.
- On a cache hit, slots that started by now are filtered out again, so a cached answer never offers a past slot.
- Redis calls have a 200 ms timeout. Any Redis error is logged and treated as a cache miss, or as a skipped invalidation; the 30-second TTL limits staleness either way.

_Alternatives:_

- Deleting keys by pattern. `SCAN` and `DEL` are slow and race with concurrent writers.
- A cache per resource and day. Finer invalidation, but each request would assemble many entries; per-venue versioning is simpler and invalidates rarely enough.

### D9. Contracts

- `packages/contracts/src/catalog.ts` holds the request and response schemas: venue, resource, service, opening hours, exception, pricing rule, availability query and response. Catalog validates with them, and the gateway documents them.
- `venue-updated.ts` and `booking.ts` hold the new events, registered in `events`.
- Booking timestamps use `z.iso.datetime()`, which accepts only UTC `Z`, with a refinement that `endsAt` is after `startsAt`.
- HTTP responses use `z.iso.datetime({ offset: true })`.

### D10. HTTP surface

| Access | Routes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| public | `GET /venues?category&limit&cursor`, `GET /venues/:venueId`, `GET /venues/:venueId/availability`                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| owner  | `GET /owner/venues`, `GET /owner/venues/:venueId`, `POST /venues`, `PATCH /venues/:venueId`, `POST /venues/:venueId/archive`, `POST /venues/:venueId/resources`, `PATCH /venues/:venueId/resources/:resourceId`, `POST /venues/:venueId/resources/:resourceId/archive`, the same three for `services`, `PUT /venues/:venueId/opening-hours`, `POST /venues/:venueId/exceptions`, `DELETE /venues/:venueId/exceptions/:exceptionId`, `POST /venues/:venueId/services/:serviceId/pricing-rules`, `DELETE /venues/:venueId/services/:serviceId/pricing-rules/:ruleId` |

- Every owner path names the venue, so D6's single ownership check covers it.
- POST creates are idempotent at the gateway.
- Pagination is keyset on `(created_at, id)`, with `limit` up to 50.

**Gateway.** The `Upstream` type gains `catalog`, and the config gains `CATALOG_URL`. The routes above are added to `routes.ts`. `openapi.json` and `packages/api-client` are regenerated, and their sync tests keep them honest.

### D11. Seed

`pnpm --filter @reservo/catalog db:seed` does the following:

1. Logs in to Auth at `AUTH_URL` as `owner@reservo.local` with `SEED_OWNER_PASSWORD`, then calls `GET /auth/me` to get the owner id. Seed passwords stay in env, and no database is shared.
2. Upserts three venues with fixed UUIDs, using `ON CONFLICT DO NOTHING`:
   - **Padel Club Lisboa:** `Europe/Lisbon`, EUR, 4 courts, 60- and 90-minute padel, evening and weekend peak, and a closure on 2026-12-25.
   - **Lisbon Tennis Centre:** `Europe/Lisbon`, EUR, 3 courts (clay and hard in `attributes`), 60-minute tennis.
   - **Kyiv Padel Arena:** `Europe/Kyiv`, UAH, 3 indoor courts, 90-minute padel, weekday evening peak.
3. Records one `venue.updated` per created venue.

Fixed ids make a rerun a no-op and let the seed test assert exact counts.

### D12. Tests

- **Unit**, run with `pnpm test` and no Docker:
  - the slot calculator: every grid, exception, busy-time, DST and price scenario from the spec, with a fixed `now`;
  - price rounding;
  - projection rank rules;
  - DTO validation (time zone, overlaps, decimals);
  - config.
- **Integration**, with Testcontainers for Postgres, Redis and RabbitMQ:
  - owner CRUD with ownership `404` and the `403` and `401` cases;
  - revision and outbox on a change, and none on a `400`;
  - pricing overlap `409` from the exclusion constraint;
  - cache invalidation: request, publish `booking.confirmed` to the exchange, wait for the inbox row, request again, then the same for `booking.cancelled`;
  - duplicate delivery;
  - an invalid message going to the DLQ;
  - Redis stopped;
  - the seed run twice.
- `packages/messaging` gets its own integration tests for `consumeEvents`.

## Risks / Trade-offs

- **Booking may need more event fields.** The strict schemas make any added field a new version. → Fields were chosen from what Booking's saga already defines in the architecture. `parseEvent` keeps old versions, so adding v2 is cheap.
- **Projection drift.** A message sent to the DLQ is a booking Catalog never sees, so it might offer a busy slot. → The exclusion constraint in Booking still rejects the double booking with `409`. Messages in the DLQ are visible in the RabbitMQ UI for a manual replay.
- **Clock skew between Booking and Catalog** shifts when a hold stops counting. → It only affects display. Booking's database decides the real outcome.
- **The cache version read adds a Redis round trip per request.** → Under a millisecond locally. Measured later by the k6 test.
- **Venue and resource exceptions can both exist for one date.** → The resource exception wins, except over a venue-wide closure (spec).
- **`@internationalized/date` depends on ICU time-zone data.** → Node's official builds include full ICU. Tests pin DST dates in `Europe/Warsaw`, which fails loudly if that data is missing.

## Migration Plan

- The `catalog` database and role already exist. Run `pnpm --filter @reservo/catalog db:migrate`, then `db:seed` (needs Auth running).
- `.env.example` gains the Catalog variables and `CATALOG_URL` for the gateway.
- Rollback: revert the change. No other service's data depends on Catalog yet.
