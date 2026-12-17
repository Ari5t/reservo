# Tasks

## 1. Booking API

- [x] 1.1 Add `ownerBookingListQuery` to `@reservo/contracts`, with unit tests for parsing (`from` offset timestamp, `limit` cap, `cursor`).
- [x] 1.2 Add `CatalogClient.assertOwner` (D1), with unit tests for `200`, `404`, `403`, `500`, timeout and network error, using a fake fetch.
- [x] 1.3 Add the migration for `bookings_venue_start_idx`, the `(startsAt, id)` cursor, `OwnerBookingsController` and the service method (D2). Verify:
  - a unit test for the cursor round trip;
  - integration tests for "Upcoming bookings in order", "Next page", "Client token", "Someone else's venue" and "Catalog down", against a stub Catalog;
  - `pnpm --filter @reservo/booking test:integration` passes.

## 2. Gateway and client

- [x] 2.1 Add the gateway route (D3) and regenerate `openapi.json` and the API client. Verify:
  - the route table test covers the new route and its `owner` access;
  - an integration test shows a client token gets `403` without reaching Booking;
  - the OpenAPI and client sync tests pass.

## 3. Web dashboard

- [x] 3.1 Add `currentRole()`, the `/dashboard` redirect in `proxy.ts`, the owner "Dashboard" header link, `authInterrupts` and `forbidden.tsx` (D4). Verify:
  - unit tests for the role decode;
  - end-to-end tests for "Client opens the dashboard" (`403`) and "Signed-out visitor".
- [x] 3.2 Build `/dashboard` with the owner's venues (D5). Verify an end-to-end test for "Two venues", with axe.
- [x] 3.3 Build `/dashboard/venues/[venueId]` with the date control, the bookings table, "Load more" and not-found (D5). Verify end-to-end tests for "Bookings in venue time", "No bookings", "Someone else's venue", "Load more" and "Axe on the bookings page".

## 4. Docs and checks

- [x] 4.1 Update `apps/web/README.md` (dashboard pages, the seed owner) and `docs/architecture.md` if the Booking row needs the new endpoint. Verify `pnpm format:check` passes.
- [x] 4.2 Run `pnpm turbo run lint typecheck test build`, `pnpm --filter @reservo/booking test:integration`, `pnpm --filter @reservo/gateway test:integration`, `pnpm --filter @reservo/web test:integration` and `pnpm format:check`, and verify all exit 0.
- [x] 4.3 Manual run on the real stack:
  - sign in as the seed owner, open the dashboard and a venue's bookings;
  - check that a booking held as the seed client appears with its status.

  Record what ran in this task. Cancel the booking afterwards.

  Ran on 2026-12-17: local Postgres, RabbitMQ, Redis and the user's already running Auth; I started Catalog, Booking (migrated, `bookings_venue_start_idx` applied), the gateway and the built web app, and stopped them afterwards. Held a slot as the seed client (Padel Club Lisboa, 2026-12-19 09:00 UTC); a client token on the owner list got `403`. Signed in as the seed owner in the browser: `/dashboard` redirected to `/login?next=%2Fdashboard`, then listed the three seed venues; the bookings page showed the held booking as "Awaiting payment" in venue time, next to an older cancelled booking. The booking was cancelled afterwards. Payments and Notifications were not running, so the hold stayed unpaid.

## Workflow follow-up

- Review against `specs/booking-lifecycle` and `specs/web-dashboard`, then archive on this branch and check `owner-bookings` in `openspec/roadmap.md`.
