# Proposal

## Why

Phase 2 (ADR 0007). Staff cannot see how the platform is doing, and an owner cannot see what their venues earn, without paging through lists. ADR 0017 already grants platform statistics to every staff role; nothing serves them yet. The phase 2 gate ends with a booking that shows up in both.

## What Changes

- Auth, Catalog, Booking and Payments each answer `GET /admin/stats` with numbers from their own database: accounts, venues by status, bookings by status, money paid and refunded.
- The gateway serves one `GET /admin/stats` that asks all four at once and returns one answer. A service that is down leaves its own part empty instead of failing the whole page.
- Booking answers `GET /owner/stats` with confirmed and cancelled bookings and revenue for each venue of the calling owner.
- Both take a period: the last 7, 30 or 90 days, 30 by default.
- The admin app gets a "Statistics" page for all staff, the business app one for owners.

Out of scope: charts and daily series, custom date ranges, occupancy, CSV export, caching, conversion between currencies, and an analytics service with its own read model (listed under Later in the roadmap).

## Capabilities

### New Capabilities

- `platform-statistics`: what each service counts for staff, what Booking counts for an owner, and the period both use.

### Modified Capabilities

- `api-gateway`: a route may gather its answer from several services; the two statistics routes.
- `admin-console`: a statistics page and its link for all staff.
- `business-console`: a statistics page for the owner's venues.

## Impact

- **Services:** Auth, Catalog, Booking and Payments (one read-only endpoint each, a second one in Booking), Gateway (aggregated route, OpenAPI document). No migration, no event change.
- **Packages:** `contracts`, and `api-client` regenerated.
- **Apps:** `admin`, `business`.
- **Docs:** ADR 0019 on statistics without an analytics service; `docs/architecture.md`.
- **Dependencies:** none added.
