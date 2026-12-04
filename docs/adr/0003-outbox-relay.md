# ADR 0003: Transactional outbox and relay

- Status: accepted
- Date: 2026-12-04
- Change: `openspec/changes/auth-service`

## Context

Services must publish events (`user.registered`, later `booking.*` and `payment.*`) whenever their state changes. Writing to the database and to RabbitMQ in two separate steps loses events on a crash between them, or publishes events for changes that rolled back.

## Decision

1. **Outbox table per service.** `@reservo/messaging` defines the `outbox` table, and each service re-exports it from its Drizzle schema, so the table lives in that service's own database and migrations.
2. **Atomic recording.** `recordEvent(tx, event)` validates the event against its Zod contract from `@reservo/contracts` and inserts it inside the caller's transaction. An invalid event throws, which rolls back the state change too.
3. **In-process polling relay.** `OutboxRelay` runs inside the service process. Each cycle runs in one transaction:
   1. Claim up to 100 unpublished rows ordered by `seq`, with `FOR UPDATE SKIP LOCKED`.
   2. Publish them on an amqplib _confirm_ channel to the durable topic exchange `reservo.events`: routing key = event type, `messageId` = event id, persistent delivery.
   3. Wait for broker confirms.
   4. Set `published_at` and commit.

   On failure the batch rolls back and its `attempts` and `last_error` (the message only, never the payload) are recorded. The relay then backs off exponentially (capped at 30 seconds) and reconnects.

4. **Polling interval:** 1 second when the outbox is drained, and immediately again after a full batch.

## Consequences

- **Delivery is at-least-once.** A crash after the broker confirms but before the commit republishes the batch. Consumers must deduplicate by `messageId`; the inbox arrives with the first consumer.
- **Ordering** holds per relay instance. With several relays, `SKIP LOCKED` lets them run in parallel without claiming the same rows, but there is no global order, so consumers must not rely on it.
- **Latency** is up to the polling interval. `LISTEN/NOTIFY` could wake the relay sooner if that ever matters.
- **Isolation:** the relay shares the process with the HTTP server but has its own small connection pool and never lets an error escape its loop. It can move to a separate process later without code changes, because it is a self-contained class.
- **Alternatives rejected:**
  - Publishing directly after commit: events are lost on a crash.
  - Debezium or other change-data capture: too much infrastructure for this project.
  - A separate relay service from day one: an extra deployable unit with no benefit yet.
