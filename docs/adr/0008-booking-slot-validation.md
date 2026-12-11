# ADR 0008: Slot validation through Catalog, constraint decides races

- Status: accepted
- Date: 2026-12-11
- Change: `openspec/changes/booking-service`

## Context

A booking must hold a slot that Catalog offers: the grid, the opening hours, the price and the venue's time zone are Catalog's rules. Booking must also never create two overlapping active bookings of one resource, even when many requests arrive at once or when Catalog's answer is up to 30 seconds old. Services never read another service's database.

## Decision

1. **Slot validation through Catalog's public API.** To hold a slot, Booking calls `GET {CATALOG_URL}/venues/:venueId/availability` with a 2-second timeout and looks for the slot that starts at the requested instant. It takes `endsAt`, `price` and `currency` from that answer. The call goes to Catalog directly, not through the gateway: it is service to service, needs no user token, and spends none of the user's rate limit. Booking does not know the venue's time zone, so it asks for the UTC day before and after `startsAt`.
2. **The exclusion constraint decides races.** `EXCLUDE USING gist (resource_id WITH =, period WITH &&) WHERE (status IN ('held', 'confirmed'))` is the only thing that settles two requests for one slot. Application checks (Catalog's answer, the overdue-hold sweep) exist to give good answers. The error `23P01` becomes `409` with problem type `slot-unavailable`, whatever the code did before.
3. **Overdue holds are expired on insert.** Before inserting, Booking expires `held` rows of the same resource that overlap the period and have passed `hold_expires_at`, in the same transaction, with their `booking.expired` events. A slot that Catalog shows as free is therefore never blocked by a hold the expiry worker has not reached yet.
4. **Idempotency backstop.** `UNIQUE (user_id, idempotency_key)` makes a repeat that slips past the gateway's Redis store return the first booking. A repeat is answered before Catalog is asked, because its own hold already makes the slot busy there.

## Consequences

- Booking cannot create holds while Catalog is down (`503`). Reads, cancel and expiry keep working.
- Catalog's stale cache can reject a slot freed in the last 30 seconds, or offer one just taken. The first costs a retry; the second is caught by the constraint.
- The k6 test sends many requests to Catalog; its cache answers almost all of them. If Catalog becomes the bottleneck, a short in-process cache in Booking can be added.
- `booking.held` v1 gained `price` and `currency` in place, because no producer had emitted it yet. Every later change follows the versioning rule.
- **Alternatives rejected:**
  - A copy of Catalog's venues in Booking, built from `venue.updated`: the event carries only an id and a revision, so Booking would call Catalog anyway and duplicate the slot calculator.
  - A dedicated internal "validate this slot" endpoint in Catalog: the public endpoint already answers the question.
  - Trusting the client's end time and price: price and grid are Catalog's rules.
