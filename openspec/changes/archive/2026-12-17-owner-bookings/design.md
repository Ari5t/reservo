# Design

## Context

What exists today:

- **Booking:**
  - stores `venueId` and `period` on every booking;
  - lists a client's bookings by `(created_at, id)` with an opaque cursor;
  - asks Catalog's public availability API with a 2-second timeout (`CatalogClient`).
- **Catalog:** `GET /owner/venues/{venueId}` answers `404` for a venue the caller does not own. `venue.updated` carries no owner, so Booking cannot learn ownership from events without a new event version.
- **Gateway:** forwards `Authorization` to upstreams; routes declare `access`, query schemas and responses, and drive the OpenAPI document and the API client.
- **Web:**
  - holds the access token in the `rs_at` cookie;
  - the JWT carries `role`;
  - `proxy.ts` guards `/bookings/*`;
  - end-to-end tests run against a stub gateway.

## Goals / Non-Goals

**Goals:**

- The owner list is correct and cheap: one Catalog call and one indexed query per page.
- A client or another owner learns nothing about a venue's bookings, not even whether the venue exists.

**Non-Goals:**

- No owner projection in Booking and no new event version.
- No filters beyond the start date.

## Decisions

### D1. Ownership by a synchronous Catalog call with the caller's token

`CatalogClient.assertOwner(venueId, authorization)` calls `GET {CATALOG_URL}/owner/venues/{venueId}` with the caller's `Authorization` header and a 2-second timeout. Catalog's answer maps as follows:

| Catalog                                 | Booking                     |
| --------------------------------------- | --------------------------- |
| `200`                                   | go on                       |
| `404`, `403`                            | `404`                       |
| anything else, timeout or network error | `503` `catalog-unavailable` |

The call happens before the query.

**Alternative:** a `venue.updated` v2 with `ownerId`, projected into Booking. It needs an event version bump, a backfill for existing venues, and a projection that can lag behind ownership. That is too much for a read-only list.

### D2. Endpoint and query

`GET /owner/venues/:venueId/bookings` is served by a new `OwnerBookingsController` with `@Roles('owner')`.

The query is `ownerBookingListQuery` in contracts:

- `from`: an offset timestamp, optional;
- `limit` and `cursor`: the same rules as the client list.

The response reuses `bookingListJson`, so no user ids leave Booking.

SQL:

```sql
WHERE venue_id = $1 AND lower(period) >= $from
  AND (lower(period), id) > ($cursorStart, $cursorId)
ORDER BY lower(period), id
LIMIT $limit + 1
```

The cursor encodes `(startsAt, id)` in its own encoder, next to the existing one. The migration adds `bookings_venue_start_idx` on `(venue_id, lower(period), id)`.

### D3. Gateway route

Route entry:

- `owner('GET', '/owner/venues/:venueId/bookings', …)`, upstream `booking`;
- query `ownerBookingListQuery`;
- responses `200 bookingListJson`, `404`, `503`.

`pnpm --filter @reservo/gateway openapi` and `pnpm --filter @reservo/api-client generate` (the existing scripts) regenerate the artifacts, and the existing sync tests guard them.

### D4. Web: role for navigation, `forbidden()` for clients

`src/server/session.ts` gets `currentRole()`. It decodes the payload of `rs_at` without verifying it: the role only picks links and pages, and the gateway enforces access on every call.

`proxy.ts` treats `/dashboard` and `/dashboard/*` like `/bookings/*` for the signed-out redirect.

The `(dashboard)` layout calls `forbidden()` for non-owners. This needs `experimental.authInterrupts` in `next.config`, and an `app/forbidden.tsx` shows the "for venue owners" message with status `403`.

### D5. Web: pages

- **`/dashboard`:** `GET /owner/venues` as cards, with an "Archived" badge and links.
- **`/dashboard/venues/[venueId]`:**
  - **Data:** `GET /owner/venues/{venueId}` gives the name, time zone, currency, services and courts (archived ones included, so old bookings still resolve their names).
  - **Bookings:** `GET /owner/venues/{venueId}/bookings` with `from` set to local midnight of `date` in the venue's time zone (`@internationalized/date`).
  - **Date control:** a Solune `Calendar` with no minimum, which `router.replace`s `?date=`.
  - **Table:** a semantic `<table>` with Tailwind styles and Solune `Badge` for status. "Load more" keeps a `cursors` trail like the search page.
  - **Errors:** an unknown or foreign venue calls `notFound()`; other gateway failures go to `error.tsx`.

The date and money helpers from `web-booking-flow` are reused.

### D6. Tests

- **Booking:**
  - unit tests for the cursor round trip and the `assertOwner` status mapping, with fake fetch;
  - integration tests (Testcontainers, a stub Catalog on a local port) for every `booking-lifecycle` scenario added here.
- **Gateway:** the route table test with the owner role, plus the client-gets-403 integration case next to the existing access tests.
- **Web:**
  - a unit test for the role decode (bad token → no role);
  - end-to-end tests with new stub fixtures (an owner user with two venues and bookings) for every `web-dashboard` scenario, with axe.

## Risks / Trade-offs

- **[Booking now depends on Catalog for reads too]** One extra call per page, with a 2-second timeout. A Catalog outage degrades only this list (`503`); holds already depend on Catalog.
- **[An unverified role in the web app]** A forged cookie only shows a page whose data calls fail with `403` at the gateway. Access never rests on it.
- **[`authInterrupts` is experimental]** If it misbehaves in Next 16.5, render the 403 message from the layout and accept status `200`, and note the deviation.
