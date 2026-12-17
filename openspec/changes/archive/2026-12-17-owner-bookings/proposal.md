# Proposal

## Why

Phase 1 promises venue owners a read-only list of their bookings (ADR 0007). Booking today lists only the caller's own bookings, and the web app has no dashboard. Split out of `web-booking-flow`, because it needs a new backend endpoint.

Phase 1 (booking core). Touches Booking, the gateway, `@reservo/contracts`, `@reservo/api-client` and `apps/web`.

## What Changes

- **Booking: `GET /owner/venues/{venueId}/bookings`** for owners.
  - Booking checks ownership by calling Catalog's `GET /owner/venues/{venueId}` with the caller's token. A venue the caller does not own answers `404`, the same as an unknown one.
  - The endpoint lists the venue's bookings that start at or after `from` (default: now), every status, ordered by start time, with cursor paging.
  - A new index on (venue, start) keeps the query cheap.
- **Gateway:** one new route with the `owner` role. The OpenAPI document and the API client are regenerated.
- **Contracts:** the query schema for the new endpoint. The response reuses the booking list shape.
- **Web dashboard (`/dashboard`):**
  - `/dashboard` lists the owner's venues.
  - `/dashboard/venues/[venueId]` lists that venue's bookings, from a chosen date in the venue's time zone. Each row shows time, service, court, price and a status badge, with "Load more".
  - Clients and signed-out visitors are kept out, and the header shows a "Dashboard" link to owners.

Out of scope:

- Editing anything from the dashboard: venues, schedules and prices still come from the seed and the owner API.
- Client names or emails on the list: Booking does not have them.

## Capabilities

### New Capabilities

- `web-dashboard`: the owner's pages in the web app, their access rules, and the read-only venue bookings list.

### Modified Capabilities

- `booking-lifecycle`: adds a requirement for listing a venue's bookings to its owner. Existing requirements do not change.

## Impact

- `services/booking`:
  - a controller and service method;
  - a Catalog ownership call next to the existing availability call;
  - a migration with the new index;
  - unit and integration tests.
- `services/gateway`: a route table entry, plus the regenerated `openapi.json` and `schema.gen.ts`.
- `packages/contracts`: `ownerBookingListQuery`.
- `apps/web`:
  - the `(dashboard)` route group;
  - a role read from the access token's claims, for navigation only, since the gateway enforces access;
  - stub gateway fixtures and end-to-end tests.
- No new dependencies.
