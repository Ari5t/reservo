# Proposal

## Why

A client can only book what Catalog says exists and is free. Venues, courts, services, opening hours and peak prices have to exist before Booking can hold a slot, and the slot picker needs free slots with prices. This is also the first service that consumes events, so it brings the inbox that every later consumer reuses.

**Phase:** 1 (Booking core). **Niche:** sports courts (padel, tennis).
**Services touched:** `catalog`, implemented for real, and `gateway`, which gains the Catalog routes. Shared packages: `packages/contracts` (Catalog DTOs and the `venue.updated` and `booking.*` event schemas) and `packages/messaging` (inbox and consumer).

## What Changes

- `services/catalog` becomes a NestJS service with its own Postgres database (`catalog`, already created by the local stack), a Drizzle schema and SQL migrations, following the `auth` service's structure.
- **Generic model:** `Venue` (category, IANA time zone, currency, owner), `Resource` (a court), `Service` (duration, start step, capacity, base price, the resources it runs on), weekly opening hours, schedule exceptions (closed or special hours for a date, venue-wide or per resource), and `PricingRule` (a price for a service on chosen weekdays and local times). Core tables have no court-specific columns; court details (surface, indoor, lights) live in a JSON `attributes` field filled by seed data.
- **Owner endpoints** (role `owner`, and only for venues the caller owns) to create, update and archive venues, resources and services, to set opening hours, to add and remove exceptions, and to manage pricing rules.
- **Public endpoints:** list and read venues with their resources and services, and get the free slots of a venue for a service and a date range, optionally for one resource, with the price of each slot.
- **Slot calculation:** slots are generated from opening hours and exceptions on the service's start step, minus busy intervals and past times. A slot crossing a peak boundary is priced per minute at the rate in force during each minute. All calculation happens in the venue's time zone. The API speaks ISO 8601 with offsets and handles DST change days.
- **Busy intervals:** Catalog keeps its own projection of booked time, built from `booking.held`, `booking.confirmed`, `booking.cancelled` and `booking.expired` events, so held slots also show as taken. A held interval stops counting when its hold expires, even if `booking.expired` never arrives.
- **Availability cache** in Redis with a 30-second TTL, invalidated when a booking event changes a resource's busy time and when an owner changes the venue. If Redis is down, Catalog computes without a cache.
- **Events:** every owner change publishes `venue.updated` through the outbox, in the same transaction.
- **Inbox:** `packages/messaging` gets an inbox table and a RabbitMQ consumer that validates each message against its contract, processes it in a transaction with the inbox record, and skips duplicates.
- **Contracts:** `venue.updated` v1 and `booking.held`, `booking.confirmed`, `booking.cancelled` and `booking.expired` v1 are defined now, ahead of the Booking service that will publish them. Catalog request and response schemas also live in `packages/contracts`, so the gateway's OpenAPI document uses them.
- **Gateway:** Catalog routes are added to the route table, with `owner`-only access on management routes. The OpenAPI file and the typed API client are regenerated.
- **Seed:** three venues (padel and tennis) in two time zones, with realistic hours, exceptions and peak pricing, owned by the seeded owner user.
- An ADR on slot calculation (time zones, DST, the start-step grid and per-minute pricing) and one on the busy-interval projection and inbox.
- `docs/architecture.md`: Catalog also consumes `booking.held` and `booking.expired`.

**Out of scope:** resource pools and automatic allocation (restaurants), plain-language search (phase 4), opening hours that run past midnight, minimum lead time and booking windows, cancellation policies, images and media, Docker images for services, and the Booking service itself.

## Capabilities

### New Capabilities

- `venue-catalog`: venues, resources, services, opening hours, schedule exceptions and pricing rules; owner-only management of one's own venues; public reads; the generic model with free-form attributes; `venue.updated` on every change; the development seed.
- `slot-availability`: free-slot calculation and per-slot pricing in the venue's time zone, the public availability endpoint, the busy-interval projection from booking events, and the availability cache with its invalidation.
- `event-inbox`: consuming events from the bus with schema validation, exactly-once processing per event id through an inbox table, and handling of invalid messages.

### Modified Capabilities

- `event-contracts`: adds `venue.updated` v1 and `booking.held`, `booking.confirmed`, `booking.cancelled` and `booking.expired` v1.

## Impact

- **Code:** `services/catalog` (new NestJS app, Drizzle schema and migrations, seed); `packages/contracts` (Catalog DTOs, new event schemas); `packages/messaging` (inbox table, consumer); `services/gateway` (routes, `CATALOG_URL`, OpenAPI file); `packages/api-client` (regenerated types); `.env.example`; `README.md`; `docs/architecture.md`; `docs/adr/`.
- **APIs:** new `/venues…` routes on the gateway. No existing route changes.
- **Dependencies:** `@internationalized/date` for time-zone and DST arithmetic (the same library React Aria uses in the frontend); `ioredis`, already in the pnpm catalog.
- **Systems:** Catalog connects to its own Postgres database, to Redis and to RabbitMQ (durable queue `catalog.booking-events` and a dead-letter queue). The seed needs Auth running to look up the owner's id.
