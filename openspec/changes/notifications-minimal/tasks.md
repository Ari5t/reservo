# Tasks

## 1. Service foundation (`services/notifications`)

- [x] 1.1 Turn the shell into a NestJS 12 application context on the `booking` template, with no HTTP server: Zod config with `ConfigError`, pino, SWC build, ESM Jest unit and integration configs, `dev`/`build`/`start`/`db:*` scripts, graceful shutdown, `./testing` entry point. Verify with a config unit test and an `AppModule` boot test.
- [x] 1.2 Add the Drizzle schema (`users`, `bookings`, `emails` with `UNIQUE (kind, booking_id)`, `inbox`) and the first migration. Verify in an integration test that migrating twice is a no-op and that a second email of the same kind for one booking raises `23505`.
- [x] 1.3 Add the test harness: Postgres and RabbitMQ containers, a stub Catalog server, log capture, `startApp`, `resetDb`, and a helper that publishes an event to `reservo.events` and waits for its inbox row. Verify with a smoke integration test that publishes `user.registered` and finds the user row.

## 2. Emails

- [x] 2.1 Implement `render` (subject, plain-text body, local time with `Intl.DateTimeFormat`, UTC fallback). Verify with unit tests for both kinds, a DST date in `Europe/Lisbon` and the no-venue fallback.
- [x] 2.2 Implement the Catalog venue client (`200` → name and time zone; `404` → `null`; other statuses, timeouts and network errors throw). Verify with unit tests against a fake fetch for each case.
- [x] 2.3 Implement the consumer on `notifications.events`: upsert users, record booking owners, store emails with `ON CONFLICT DO NOTHING`, warn on an unknown recipient, log committed emails in `afterCommit`. Verify with integration tests for every scenario in the `booking-notifications` spec: paid booking, client cancels, redelivered confirmation, user registered before Notifications ran, cancellation without a seen hold, Catalog down, archived venue.

## 3. Docs and verification

- [x] 3.1 Update `docs/architecture.md` (Notifications consumes `user.registered`, `booking.held`, `booking.confirmed` and `booking.cancelled` in phase 1). Add Notifications to `README.md`, including the note to start it before the Auth seed, and add `NOTIFICATIONS_DATABASE_URL` to `.env.example`. Verify that every new README command runs as written.
- [ ] 3.2 From a clean checkout, run `pnpm install --frozen-lockfile`, lint, typecheck, the format check, `pnpm test` and `pnpm test:integration`. Then run Auth, Catalog, Booking, Payments (stub Stripe), Notifications and the gateway locally, start Notifications before seeding, hold and pay for a slot, and see the confirmation email in the Notifications log.

## Workflow follow-up

- Review the implementer's commits against this file and the specs, run the tests, then archive on this branch (check `notifications-minimal` in `openspec/roadmap.md` in the archive commit) and open the PR.
