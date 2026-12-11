# Design

## Context

`services/booking` is still a shell from `bootstrap-monorepo`. The local stack already creates the `booking` database and role. Earlier changes left patterns to reuse:

- `catalog` is the most recent service template: NestJS 12, Zod DTOs through `ZodValidationPipe`, `nestjs-pino` with redaction, Drizzle with SQL migrations and the `tstzrange` custom type, an injected `CLOCK`, the outbox relay, Jest ESM unit and integration configs, and a Testcontainers harness.
- `@reservo/messaging` has `recordEvent`, the relay and the inbox. Booking only publishes in this change, so it needs no inbox yet.
- `@reservo/contracts` already defines `booking.held`, `booking.confirmed`, `booking.cancelled` and `booking.expired` v1, and Catalog consumes them into its busy-time projection (ADR 0006).
- The gateway owns idempotency in Redis, scoped per user, and forwards only `content-type`, `accept`, `accept-language` and `authorization`.
- Catalog's public `GET /venues/:venueId/availability?serviceId&from&to&resourceId` returns free, future slots with `start`, `end` and `price`, and the venue's `currency`.

See proposal.md for scope and the specs for behavior.

## Goals / Non-Goals

**Goals:**

- The exclusion constraint is the only thing that decides a race. Application checks exist for good error messages, not for correctness.
- Every state change goes through one function: a conditional update plus its event in one transaction.
- The shape that `payments-service` needs (confirm on `payment.succeeded`, price in `booking.held`) is in place, so that change adds a consumer and nothing else in Booking's core.

**Non-Goals:**

- A local copy of Catalog's data in Booking.
- Optimistic locking with a `version` column. Conditional `WHERE status = …` updates give the same guarantee for a state machine this small.
- Cleaning up old bookings.

## Decisions

### D1. Same service shape as `catalog`

Booking copies Catalog's module layout and tooling. Environment: `BOOKING_PORT` (3003), `BOOKING_DATABASE_URL`, `RABBITMQ_URL`, `AUTH_JWT_PUBLIC_KEY`, `CATALOG_URL`, `LOG_LEVEL`. Redis is not needed.

### D2. Shared token guard in `packages/nest-auth`

`BearerAuthGuard`, `@Roles` and `AuthenticatedRequest` move from `services/catalog/src/auth` to a new `@reservo/nest-auth` package. The guard takes the PEM public key through an injection token (`AUTH_PUBLIC_KEY`) that each service provides from its own config, so the package knows nothing about service config. Catalog's guard tests move with it; Catalog keeps one integration test that a route is protected.

The gateway's `AccessControl` (route-table driven, not a Nest guard) and Auth's guard stay as they are: different shapes, and moving them is not needed for Booking.

_Alternatives:_ a fourth copy. Rejected: Catalog's `shortcut:` comment names Booking as the trigger.

### D3. Schema

| Table      | Columns                                                                                                                                                                                                             | Notes                                                                                                                                                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `bookings` | `id`, `user_id`, `venue_id`, `service_id`, `resource_id`, `period` tstzrange `[)`, `status` text, `hold_expires_at`, `price` int, `currency` char(3), `idempotency_key`, `request_hash`, `created_at`, `updated_at` | `CHECK status IN (…)`; `EXCLUDE USING gist (resource_id WITH =, period WITH &&) WHERE (status IN ('held','confirmed'))`; `UNIQUE (user_id, idempotency_key)`; index `(user_id, created_at DESC, id DESC)`; partial index `(hold_expires_at) WHERE status = 'held'` |
| `outbox`   | from `@reservo/messaging`                                                                                                                                                                                           |                                                                                                                                                                                                                                                                    |

- `btree_gist` is created by the first migration, as in Catalog.
- `tstzrange` is copied from Catalog's `db/ranges.ts`. `// shortcut: second copy of the tstzrange type; move it to a shared package on a third user`. Two small copies beat a package for one 20-line type.
- `request_hash` is a SHA-256 of the canonical body (`venueId|serviceId|resourceId|startsAt` as an instant), so a repeat with an equal body in another JSON order or offset still matches.
- Unique key `(user_id, idempotency_key)`, not a global unique as the architecture sketch has: keys are client-chosen, so a global key would let one user block another.

### D4. Slot validation through Catalog's public API

To hold a slot, Booking calls `GET {CATALOG_URL}/venues/{venueId}/availability?serviceId&resourceId&from&to` with a 2-second timeout. Booking doesn't know the venue's time zone, so `from` and `to` are the UTC date of `startsAt` minus one day and plus one day; any time zone's local date falls in that window. It then looks for the slot whose `start` is the same instant as `startsAt`.

| Catalog answer                               | Booking answer                               |
| -------------------------------------------- | -------------------------------------------- |
| `200` with a matching slot                   | continue with its `end`, `price`, `currency` |
| `200` without it                             | `409 slot-unavailable`                       |
| `404` (venue or service unknown or archived) | `422`                                        |
| `400` (resource not used by the service)     | `422`                                        |
| timeout, network error, `5xx`                | `503`                                        |

Catalog's answer can be up to 30 seconds stale (its cache), so it may offer a slot that was just taken. That is fine: the exclusion constraint has the last word (D5). It may also miss a slot freed in the last 30 seconds; the client gets `409` and retries.

The call goes to Catalog directly, not through the gateway: it is service-to-service, needs no user identity, and must not spend the user's gateway rate limit. It reads Catalog's API, not its database, so the "no shared databases" rule holds. Recorded in ADR 0008.

_Alternatives:_

- A projection of Catalog's venues in Booking from `venue.updated`. Rejected: the event carries only `venueId` and `revision`, so Booking would have to call Catalog anyway, and it would duplicate the slot calculator.
- An internal Catalog endpoint "validate this slot". Rejected for now: the public endpoint already answers the question, with no new Catalog code.
- Trust the client's `endsAt` and price. Rejected: price and grid are Catalog's rules.

### D5. Creating a hold

In one transaction:

1. Look up `(user_id, idempotency_key)`. Found: same `request_hash` → return it as `201`; different → `422`. (A race between two equal keys is settled by the unique index: catch `23505`, then re-read and answer as above.)
2. Expire overdue holds that overlap the requested period: `UPDATE bookings SET status = 'expired' WHERE resource_id = $1 AND period && $2 AND status = 'held' AND hold_expires_at <= $now RETURNING …`, and record `booking.expired` for each row.
3. Insert the booking as `held` with `hold_expires_at = now + 10 min`, and record `booking.held`.
4. Commit. Error `23P01` from step 3 rolls everything back and becomes `409 slot-unavailable`.

The Catalog call (D4) happens before the transaction, so no database transaction waits on HTTP.

`now` comes from the injected `CLOCK`, the same one the expiry worker uses, so tests control time. The hold length is a constant, `HOLD_MINUTES = 10`.

### D6. One transition function

`transition(tx, bookingId, from: Status[], to: Status)` runs `UPDATE bookings SET status = $to, updated_at = $now WHERE id = $id AND status = ANY($from) RETURNING *`, and when a row comes back records the matching event. No row means the booking was not in an allowed state; the caller decides the HTTP answer by reading the current state. The allowed transitions are one table in code, unit tested:

```text
held      → confirmed, cancelled, expired
confirmed → cancelled
```

Cancel: `transition(id, ['held','confirmed'], 'cancelled')` scoped by `user_id`. On no row: `cancelled` → `200` as is, `expired` → `409`, missing or another user's → `404`.

`held → confirmed` is in the table but has no caller yet; `payments-service` adds it.

### D7. Expiry worker

A Nest service with a `setInterval` every 10 seconds (constant). Each tick, in one transaction:

```sql
UPDATE bookings SET status = 'expired', updated_at = $now
WHERE id IN (
  SELECT id FROM bookings
  WHERE status = 'held' AND hold_expires_at <= $now
  ORDER BY hold_expires_at LIMIT 100
  FOR UPDATE SKIP LOCKED)
RETURNING *;
```

plus one `booking.expired` per returned row. It loops while a full batch comes back. `SKIP LOCKED` lets several instances run side by side; the `status = 'held'` filter after locking stops a booking cancelled meanwhile from being expired. Ticks don't overlap: a tick that is still running skips the next one. The worker stops on shutdown before the pool closes.

10-second ticks meet the spec's 30-second bound with margin, and D5 step 2 makes the delay invisible to clients.

### D8. HTTP surface

| Route                       | Access | Notes                                                         |
| --------------------------- | ------ | ------------------------------------------------------------- |
| `POST /bookings`            | client | idempotent at the gateway; key also required by Booking       |
| `GET /bookings`             | client | `limit` 1–50 (default 20), `cursor`                           |
| `GET /bookings/:id`         | client |                                                               |
| `POST /bookings/:id/cancel` | client | not idempotent at the gateway; cancel is naturally repeatable |

`client` only: owners and operators get `403` at the gateway and in Booking. The owner bookings list arrives with `web-booking-flow`.

Errors are problem details, as in Catalog; `slot-unavailable` is a stable `type` the frontend can match. The cursor is base64url of `createdAt|id`.

**Contracts** (`packages/contracts/src/booking-api.ts`): `bookingCreateDto` (strict; `startsAt` with offset), `bookingListQuery`, `bookingJson`, `bookingListJson`. `booking.held` v1 gains `price` (`z.number().int().nonnegative()`) and `currency` (`/^[A-Z]{3}$/`).

**Gateway:** `Upstream` gains `booking`, config gains `BOOKING_URL`, `routes.ts` gains the four routes, `forward.ts` adds `idempotency-key` to the forwarded headers only when the route is idempotent. OpenAPI file and API client are regenerated; their sync tests keep them honest.

### D9. Changing `booking.held` v1 in place

The event-contracts spec says breaking changes get a new version, so that consumers of an old version keep working. No producer has ever emitted `booking.held`, so there is no old message in any queue and no consumer of the old shape outside this repository. Adding a v2 would leave a v1 nobody can send. Catalog's projection ignores the new fields; only its test fixtures change.

### D10. Tests

- **Unit** (no Docker): transition table; request hash canonicalization (offset and key order); Catalog answer mapping (D4 table) against a fake fetch; cursor encode and decode; DTOs; config.
- **Integration** (Testcontainers Postgres and RabbitMQ, Catalog replaced by a small stub HTTP server):
  - hold happy path with the `booking.held` row in the outbox;
  - 50 concurrent `POST`s for one slot through `Promise.all` → one `201`, 49 `409`, one active row;
  - touching periods; rebook after cancel; overdue hold not yet swept;
  - idempotent repeat, different body `422`, per-user keys, two concurrent equal keys;
  - cancel (hold, twice, expired, another user's), concurrent cancel and expiry;
  - expiry worker with a moved clock, and two workers over 20 holds;
  - list paging and privacy; `401`, `403`;
  - Catalog stub returning 404, 400, 500 and hanging.
- **Cross-service** (gateway e2e test, extended): gateway + Auth + Catalog + Booking + relay; hold a seeded slot through the gateway, and Catalog's availability no longer lists it.
- **`@reservo/nest-auth`:** Catalog's existing guard unit tests, moved.

## Risks / Trade-offs

- **Booking depends on Catalog being up to create holds.** → `503` with a clear problem type. Reads, cancel and expiry keep working. A cache in Booking would add staleness for little gain locally.
- **Catalog's stale cache can reject a slot freed in the last 30 seconds.** → Only costs a retry. Catalog invalidates on booking events, so this mostly happens when an event is in flight.
- **The 500-attempt k6 test sends 500 requests to Catalog.** → Catalog's 30-second cache answers almost all of them. If k6 shows Catalog as the bottleneck, `load-test` can add a short in-process cache in Booking.
- **Clock skew between Booking and Catalog** changes when a hold stops showing as busy. → Booking's own clock decides D5 step 2, so the two only disagree on display.
- **`booking.held` v1 changes in place.** → Safe only because nothing ever emitted it (D9); from now on every change follows the versioning rule.

## Migration Plan

- The `booking` database and role already exist. Run `pnpm --filter @reservo/booking db:migrate`.
- `.env.example` gains the Booking variables and `BOOKING_URL` for the gateway.
- Rollback: revert the change. Catalog keeps working; it never received a `booking.*` event before this change.
