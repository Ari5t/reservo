# ADR 0019: Statistics without an analytics service

- Status: accepted
- Date: 2026-12-25

## Context

Staff need platform numbers and owners need bookings and revenue per venue (ADR 0017 gives statistics to every staff role). The data lives in four service databases, and no service may read another's.

## Decision

1. **Each service counts its own tables live**, for the last 7, 30 or 90 days by creation time. No new table, event or migration.
2. **The gateway aggregates the platform page.** `GET /admin/stats` asks Auth, Catalog, Booking and Payments at once. A part whose service is unreachable, failing or slower than 5 seconds is `null`; a `4xx` from any part is returned instead of the statistics, so Auth can refuse a deactivated account.
3. **Owner revenue comes from Booking alone**: the total price of the confirmed bookings. This equals the money kept only because every paid cancellation is refunded in full (ADR 0018).

## Consequences

- A change that adds partial refunds or cancellation fees must move owner revenue to Payments, which would then need to know venues.
- The staff queries scan whole tables; an index on `created_at` is the first step when they get slow.
- The parts are read at slightly different moments and can disagree by a booking or two.
- **Deploy the four services, then the gateway, then the apps.** An older service answers `404`, which the gateway passes on.
- **Alternatives rejected:**
  - An analytics service with its own read model: a service, a database and consumers for a few counts. It stays under Later.
  - The admin app calling four routes: four upstream addresses in the public API for one screen.
  - Failing the whole request when one service is down: it hides three good answers.
