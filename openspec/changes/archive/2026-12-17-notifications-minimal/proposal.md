# Proposal

## Why

A client who books and pays hears nothing back. Phase 1 needs the smallest notification path that shows the event flow end to end: a booking confirmation and a cancellation notice, "sent" by writing them to the log. It also gives a real SMTP sender one place to plug in later.

**Phase:** 1 (Booking core).
**Services touched:** `notifications`, implemented for real. No other service, contract or gateway route changes.

## What Changes

- `services/notifications` becomes a NestJS application context, with no HTTP server, its own Postgres database (`notifications`, already created by the local stack), Drizzle migrations and one event consumer.
- **Recipients from events:**
  - `user.registered` stores each user's email;
  - `booking.held` stores which user each booking belongs to, because `booking.cancelled` carries no `userId`.
- **Emails:**
  - on `booking.confirmed`, a confirmation;
  - on `booking.cancelled`, a cancellation notice.

  Each email names the venue and the local start and end time. Notifications reads both from Catalog's public venue API.

- **"Sending" is logging:** each email is stored in an `emails` table in the same transaction as the inbox record, then written to the log once the transaction commits. One booking gets at most one email of each kind.
- **Missing data:**
  - unknown recipient (an email that never arrived, or a booking whose hold was never seen) → a warning, and no email;
  - Catalog unreachable → the event is retried with the consumer's backoff;
  - venue gone → the email falls back to UTC times and no venue name.

**Out of scope:**

- real email delivery (SMTP or a provider), templates and HTML, localisation;
- emails for `booking.held`, `booking.expired` and `payment.*`, and reminders;
- backfilling users who registered before Notifications first started;
- an HTTP API or health endpoint;
- a Docker image.

## Capabilities

### New Capabilities

- `booking-notifications`: who gets notified about a booking and when, what the confirmation and cancellation emails contain, at most one email per booking and kind, and what happens when the recipient or the venue is unknown.

### Modified Capabilities

None.

## Impact

- **Code:** `services/notifications` (new app, schema and migration, consumer, Catalog client); `.env.example`; `README.md`; `docs/architecture.md` (Notifications consumes `user.registered`, `booking.held`, `booking.confirmed`, `booking.cancelled` in phase 1).
- **APIs:** none.
- **Dependencies:** none new.
- **Systems:**
  - Notifications connects to its own Postgres database, to RabbitMQ (queue `notifications.events`) and to Catalog over HTTP at `CATALOG_URL`.
  - It must have started at least once before users register; otherwise it misses their `user.registered` events. The README says to start it before running the Auth seed.
