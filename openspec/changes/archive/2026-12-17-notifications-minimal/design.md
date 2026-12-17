# Design

## Context

`services/notifications` is still a shell from `bootstrap-monorepo`. The local stack already creates the `notifications` database and role. What already exists:

- `consumeEvents` in `@reservo/messaging` (inbox, dead-letter queue, backoff, `afterCommit` hook); Catalog, Booking and Payments use it.
- `booking.confirmed` carries `userId`; `booking.cancelled` does not; `booking.held` does.
- `user.registered` carries `userId`, `email` and `role`.
- Catalog's public `GET /venues/:venueId` returns `name` and `timeZone`, and `404` for an unknown or archived venue.
- Booking's `CatalogClient` shows the HTTP-call pattern (timeout, error mapping, stub server in tests).

See proposal.md for scope and the specs for behavior.

## Goals / Non-Goals

**Goals:**

- One seam for sending: a real sender later replaces "log after commit" and nothing else changes.
- Logging happens only for committed emails, so a rolled-back transaction never logs a phantom email.

**Non-Goals:**

- An HTTP server. Notifications has no API, so it runs as a Nest application context.
- An outbox: Notifications publishes nothing.

## Decisions

### D1. Application context, `booking` template otherwise

`NestFactory.createApplicationContext(AppModule)` with the same config, pino, Drizzle and Jest setup as `booking`, minus the HTTP pieces. Environment: `NOTIFICATIONS_DATABASE_URL`, `RABBITMQ_URL`, `CATALOG_URL`, `LOG_LEVEL`. Shutdown hooks stop the consumer before the pool closes.

_Alternatives:_ a plain Node script. Rejected: it would be a second service shape for no saving; the Nest template is copied, not written.

### D2. Schema

| Table      | Columns                                                                                              | Notes                                              |
| ---------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `users`    | `user_id` PK, `email`                                                                                | Upsert on `user.registered`                        |
| `bookings` | `booking_id` PK, `user_id`                                                                           | Insert on `booking.held`, `ON CONFLICT DO NOTHING` |
| `emails`   | `id`, `kind` (`confirmed` / `cancelled`), `booking_id`, `recipient`, `subject`, `body`, `created_at` | `UNIQUE (kind, booking_id)`                        |
| `inbox`    | from `@reservo/messaging`                                                                            |                                                    |

The `emails` table is the record of what was sent and the hand-off point for a real sender later. Its unique key enforces "one per booking and kind" even if two different events about the same booking arrive.

### D3. One consumer

Queue `notifications.events`, routing keys `user.registered`, `booking.held`, `booking.confirmed`, `booking.cancelled`. The handler, inside the inbox transaction:

- `user.registered` → upsert `users`.
- `booking.held` → insert `bookings`.
- `booking.confirmed` → recipient from `users` by the event's `userId`; `booking.cancelled` → `userId` from `bookings`, then recipient from `users`.
  - No recipient: log a warning with the booking id (no address), return normally; the event is acked.
  - Otherwise fetch the venue (D4), render (D5), `INSERT INTO emails … ON CONFLICT DO NOTHING RETURNING *`.

`afterCommit` logs each email the transaction inserted, at `info`, with `msg: 'email sent'`, `to`, `subject` and `body`. The handler passes inserted rows to `afterCommit` through a per-event `Map` keyed by event id, emptied as it is read.

`// shortcut: the venue lookup runs inside the inbox transaction; fine at prefetch 1, move it out if throughput matters` (same trade-off as Payments' Stripe call).

### D4. Catalog client

`GET {CATALOG_URL}/venues/{venueId}`, 2-second timeout. Results:

- `200` → `{ name, timeZone }`;
- `404` → `null` (UTC fallback);
- anything else, or a timeout or network error → throw, so the consumer retries with backoff.

A copy of the shape Booking uses, not a shared package: the two clients call different endpoints.

### D5. Rendering

A pure function `render(kind, booking, venue | null) → { subject, body }`. Times come from `Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', … })`, with no new dependency. The format is `Fri 15 Jan 2027, 18:00–19:00 Europe/Lisbon`; without a venue it uses `UTC`. Plain text, English only.

The `to` address is logged on purpose: it is the "sent" email in a local, phase 1 setup. The warning for an unknown recipient never contains an address.

### D6. Tests

- **Unit:** `render` (local time across a DST date in `Europe/Lisbon`, the UTC fallback, both kinds); Catalog client against a fake fetch (`200`, `404`, `500`, timeout); config.
- **Integration** (Postgres and RabbitMQ containers, stub Catalog server, log capture as in Auth's test support): one test per spec scenario, publishing events to `reservo.events` and waiting for the inbox row.

## Risks / Trade-offs

- **[Users registered before the first start get no email]** → Documented in the README: start Notifications before the Auth seed. A replay or backfill comes with real email delivery.
- **[Email addresses in logs]** → Acceptable for the logged-email stand-in only; the real sender stops logging bodies and addresses.
- **[A cancellation of a hold the user never paid for also sends an email]** → Intended: the client knows the slot is gone. A policy can filter it later.

## Migration Plan

- Run `pnpm --filter @reservo/notifications db:migrate`.
- `.env.example` gains `NOTIFICATIONS_DATABASE_URL`.
- Rollback: revert the change. No other service depends on Notifications.
