# ADR 0006: Busy-time projection, inbox and dead-lettering

- Status: accepted
- Date: 2026-12-07
- Change: `openspec/changes/catalog-availability`

## Context

Availability needs to know which time is booked. Bookings live in the Booking service, and services never read another service's database. Asking Booking on every availability request would couple their uptime and latency. Events from RabbitMQ arrive at least once, possibly out of order, and sometimes malformed.

## Decision

1. **Local projection.** Catalog keeps `busy_intervals` (one row per booking: resource, `tstzrange` period, status, hold expiry), built only from `booking.held`, `booking.confirmed`, `booking.cancelled` and `booking.expired`.
2. **Status ranks make it order-proof.** `held` = 1, `confirmed` = 2, `cancelled` and `expired` = 3. An event inserts the row or updates it only when its rank is higher, in one `INSERT … ON CONFLICT DO UPDATE … WHERE`. Cancelled and expired are final; a late `held` never downgrades `confirmed`; a `cancelled` that arrives first leaves a row that blocks the later `held`.
3. **Inbox for exactly-once effects.** `consumeEvents` in `@reservo/messaging` inserts the event id into `inbox` and runs the handler in the same transaction. A redelivered event inserts nothing and is acked without running the handler.
4. **Delivery rules.** A durable queue per consumer (`catalog.booking-events`), prefetch 1, ack after commit. A message that is not valid JSON or fails its Zod contract is rejected to `<queue>.dlq` through the `reservo.dead-letter` exchange and logged by id and reason only. A handler failure is retried with exponential backoff up to 30 seconds.
5. **Cache invalidation after commit.** Availability answers are cached in Redis for 30 seconds under a per-venue version key. The consumer's `afterCommit` hook and every owner change `INCR` that version, so the next request recomputes. Redis errors degrade to cache misses.

## Consequences

- Availability needs only Catalog's database. Booking can be down without breaking search.
- The projection lags Booking by the relay and consumer delay, usually well under a second. A stale "free" slot is still safe: Booking's exclusion constraint rejects the double booking with `409`.
- A hold that expires without a `booking.expired` event stops counting at `holdExpiresAt`, because the busy query compares it with `now`.
- A message in the DLQ is a booking Catalog never saw. It is visible in the RabbitMQ management UI for a manual replay.
- Prefetch 1 serializes processing. Raise it with per-resource ordering if throughput ever matters.
- **Alternatives rejected:**
  - Calling Booking synchronously for busy time: couples availability to Booking's uptime and latency.
  - Last-event-wins updates: out-of-order delivery would resurrect cancelled bookings.
  - Retrying invalid messages: a schema error does not fix itself and blocks the queue.
