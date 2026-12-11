# Proposal

## Why

Catalog shows free slots, but nothing can take one yet. Booking is the core of the platform: it holds a slot for 10 minutes, guarantees in the database that one court never gets two overlapping bookings, and publishes the lifecycle events that Catalog already consumes and that Payments will drive next. The k6 gate of phase 1 (500 concurrent attempts on one slot = exactly 1 booking) tests this service.

**Phase:** 1 (Booking core). **Niche:** sports courts.
**Services touched:** `booking`, implemented for real, and `gateway`, which gains the Booking routes and forwards `Idempotency-Key`. `catalog` only switches to the shared token verifier. Shared packages: `packages/contracts` (Booking DTOs, `booking.held` gains the price) and a new `packages/nest-auth` (the token guard).

## What Changes

- `services/booking` becomes a NestJS service with its own Postgres database (`booking`, already created by the local stack), on the same template as `catalog`.
- **Hold:** `POST /bookings` with `venueId`, `serviceId`, `resourceId` and `startsAt` and a required `Idempotency-Key`. Booking asks Catalog's public availability API whether that slot is offered and free, takes its end and price from the answer, and writes a `held` booking with `hold_expires_at = now + 10 min` plus `booking.held` in one transaction.
- **Double-booking protection:** a `tstzrange` period and an exclusion constraint on active (`held`, `confirmed`) bookings of one resource. A losing concurrent insert gets `409` from the database error `23P01`, whatever the application code did.
- **Idempotency backstop:** `(user_id, idempotency_key)` is unique in the database, so a repeat that slips past the gateway's Redis store returns the first booking instead of creating a second one.
- **Lifecycle:** `held → confirmed | cancelled | expired`, `confirmed → cancelled`. Transitions are conditional updates, each with its event in the same transaction. In this change a client can cancel their own `held` or `confirmed` booking; confirmation arrives with `payments-service`.
- **Hold expiry worker:** expires overdue holds in batches with `FOR UPDATE SKIP LOCKED` and publishes `booking.expired`. A new hold on the same slot also expires overdue holds on it first, so a slot that Catalog shows as free is never blocked by a hold the worker has not reached yet.
- **Reads:** `GET /bookings` (the caller's bookings, newest first, keyset pagination) and `GET /bookings/:id` (own only).
- **Contracts:** Booking request and response schemas; `booking.held` v1 gains `price` (integer minor units) and `currency`, which Payments needs for the Payment Intent. No producer has emitted v1 yet, so v1 changes in place.
- **Shared token guard:** the fourth copy of the EdDSA verifier is the trigger recorded in Catalog's `shortcut:` comment. `BearerAuthGuard` and `@Roles` move to `packages/nest-auth`; Catalog and Booking use it.
- **Gateway:** `booking` upstream, `BOOKING_URL`, the Booking routes (client role), and `Idempotency-Key` forwarded to the upstream on idempotent routes. OpenAPI file and API client regenerated.
- ADR 0008: Booking validates the slot through Catalog's public API and relies on the exclusion constraint for races.

**Out of scope:** confirming bookings on `payment.succeeded`, compensations and refunds (`payments-service`); `booking.completed` and reschedule; the owner bookings list (`web-booking-flow`); cancellation policies and fees; a Docker image for Booking.

## Capabilities

### New Capabilities

- `booking-lifecycle`: holding a slot with idempotency and database-level double-booking protection, the booking states and allowed transitions, client cancellation, hold expiry, the caller's booking reads, and the lifecycle events Booking publishes.

### Modified Capabilities

- `event-contracts`: `booking.held` v1 also carries `price` and `currency`.
- `api-gateway`: idempotent routes forward `Idempotency-Key` to the upstream.

## Impact

- **Code:** `services/booking` (new NestJS app, Drizzle schema and migration, expiry worker); `packages/nest-auth` (new); `services/catalog` (guard import, `booking.held` test fixtures); `packages/contracts`; `services/gateway` (routes, `BOOKING_URL`, header forwarding, OpenAPI file); `packages/api-client` (regenerated); `.env.example`; `README.md`; `docs/adr/`.
- **APIs:** new `/bookings…` routes on the gateway. No existing route changes.
- **Dependencies:** none new; Booking reuses `drizzle-orm`, `pg`, `jose`, `amqplib` through `@reservo/messaging`.
- **Systems:** Booking connects to its own Postgres database and to RabbitMQ (publish only), and calls Catalog over HTTP at `CATALOG_URL`.
