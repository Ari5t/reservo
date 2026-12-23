# ADR 0018: Cancellation by the venue or by staff

- Status: accepted
- Date: 2026-12-23

## Context

Only a client could cancel a booking. An owner with a flooded court, or an admin who took a venue down, had no way to free the slots and give the money back. ADR 0017 left the confirmed bookings of a blocked owner to an admin.

## Decision

1. **`booking.cancelled` v1 gains optional `cancelledBy` (`client`, `owner`, `staff`) and `reason`.** A new version is needed only for removed, renamed or retyped fields, and events already in an outbox stay valid. Booking stores the same two values on the row, from the same update that builds the event. The staff account is not stored.
2. **A cancellation by the venue or staff refunds in full.** There is one policy for every venue: Payments already refunds in full on any `booking.cancelled`. Bookings that have started cannot be cancelled by an owner or by staff; a refund for a game that was played is a dispute.
3. **Bulk cancellation runs in committed batches of 100** within one request. A run that is cut short keeps what it committed, with its events, and a repeat finishes the rest, so the endpoint takes no `Idempotency-Key`.

## Consequences

- Consumers parse events with strict schemas, so a consumer on older code would dead-letter the new event and a client would not be refunded. **Deploy Payments, Catalog and Notifications before Booking.** Locally, restart all services together. To roll back, return Booking to the old code first; the nullable columns can stay.
- A bulk cancellation can queue hundreds of refunds; Payments handles one event at a time, so they may take minutes.
- **Alternatives rejected:**
  - A `booking.cancelled` v2: all three consumers would handle two versions for no gain.
  - Notifications asking Booking for the reason: services talk through events, and the call can fail.
  - One transaction for the whole bulk action: it locks every row and loses everything on a timeout.
  - A background job: it needs a status to poll for an action used a few times a year.
