# Design

## Context

See proposal.md for motivation. What exists and shapes the approach:

- Each gateway route names one upstream, and `forward()` sends the request on with its original URL.
- Every service but Auth guards routes with `@Roles` from `@reservo/nest-auth`. Auth's `StaffGuard` reads the stored account and admits only a superadmin and an admin.
- Payments does not store a venue. Booking stores the venue, price and currency of every booking.
- Any cancelled booking that was paid is refunded in full (ADR 0018).
- The apps abort a gateway call after 10 seconds, and the gateway gives an upstream 10 seconds by default.

## Goals / Non-Goals

**Goals:**

- Numbers read live from the tables that already exist.
- A staff page that still works while one service is down.

**Non-Goals:**

- Charts or a daily series. They need a decision about whose midnight ends a day and a new Solune component.
- Fast answers over millions of rows; see Risks.

## Decisions

### D1. Plain aggregate queries, no read model

Each service runs `count(*) filter (...)` or a `GROUP BY` over its own table. An analytics service fed by events is in the roadmap under Later, and nothing here needs it. Postgres returns `sum` and `count` as `bigint`, which the driver hands over as strings, so the queries convert them with `mapWith(Number)`.

### D2. One period for everything: rows created in the last N days

`days` is `7`, `30` or `90`. The window is counted back from the service's clock in hours, so it needs no time zone. Bookings and payments are both selected by creation time, and a payment is created seconds after its booking, so the two sections describe the same bookings except at the very edge. Statuses and refunds are as of now: a booking made 20 days ago and cancelled today counts as cancelled.

Alternative: count by the date played. An owner might expect that, but money and booking counts would then cover different sets on the staff page.

### D3. The same path in all four services

The aggregated route sends its own URL, `/admin/stats?days=N`, to each service, so `forward()` works unchanged and each service validates the query with the shared schema. Catalog accepts `days` and ignores it.

### D4. `upstream` may be a map

`Route.upstream` becomes `Upstream | Readonly<Record<string, Upstream>>`, where a map names the parts of an aggregated answer: `{ users: 'auth', venues: 'catalog', bookings: 'booking', payments: 'payments' }`. The service calls `forward()` for each part through that upstream's concurrency limiter, in parallel, then:

1. any part answered `4xx`: return that response as it is, the first in map order;
2. a part that threw a gateway error, answered `5xx`, or sent a body that is not JSON: `null`, with a warning in the log naming the part;
3. otherwise the parsed body.

Rule 1 matters for more than bad queries. Auth checks the stored account, so its `403` for a deactivated moderator must win over the three services that only see the token.

The timeout of a part is the smaller of 5 seconds and `UPSTREAM_TIMEOUT_MS`. With the usual 10 seconds a hanging service would use up the app's own 10 seconds, and the page would fail as a whole.

Alternatives rejected: the app calling four routes, which puts four upstream addresses into the public API for one screen; failing the whole request when one part fails, which hides three good answers.

### D5. Moderators in Auth

`StaffGuard` keeps its check of the stored account. The statistics endpoint needs one more role, so the guard takes the allowed roles from the route and falls back to superadmin and admin. Every existing endpoint keeps its rule.

### D6. Owner statistics come from Booking alone

Because every paid cancellation is refunded in full, the price of the confirmed bookings equals the money kept. So Payments does not need to learn about venues, which would take a migration and a backfill from another service. This holds only while refunds are always full; the code says so where the sum is made.

Booking gets the owner's venues from Catalog's `GET /owner/venues` with the caller's token, through a new `CatalogClient.ownedVenues` that reads only `id` and `name`, with the client's existing timeout and its `503`. It then groups by venue and currency, because an owner can change a venue's currency. The query filters by venue, which the existing index `bookings_venue_start_idx` serves. The response carries the names, so the app makes one call.

"Cancelled" includes holds that were cancelled before payment, by the client or by a failed payment. The row does not say whether it was ever paid.

### D7. Pages

Both pages are server components at `/stats` with links for the period, like the status filter of the venue list. The admin page has a `Card` per section with a definition list, and a table for the currencies. The business page is one table. No new Solune component, no client JavaScript. Both apps keep their home page.

## Risks / Trade-offs

- [The booking and payment queries for staff scan the whole table: neither has an index on creation time] → fine for the size of this project and a page staff open a few times a day; the code marks it with a `shortcut:` comment, and an index on `created_at` is the first step when it gets slow.
- [The parts are read at slightly different moments] → they can disagree by a booking or two; the page promises no reconciliation.
- [Partial refunds would make the owner's revenue wrong] → stated in ADR 0019 and in the code; a change that adds them must move revenue to Payments.

## Migration Plan

No database or event change. Deploy the four services first, then the gateway, then the apps. An old service behind a new gateway answers `404` to `/admin/stats`, which rule 1 would pass on, so the order matters. Roll back in reverse.
