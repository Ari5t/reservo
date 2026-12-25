# Proposal

## Why

Phase 2 (ADR 0007). Only the client can cancel a booking today. An owner with a flooded court, or an admin who took a venue down, has no way to free the slots and give the money back. ADR 0017 left confirmed bookings of a blocked owner to an admin and promised a bulk action for them; it does not exist yet.

## What Changes

- An owner cancels an upcoming booking of their venue, with a reason, from the bookings page of the business app.
- A superadmin or an admin sees a venue's upcoming bookings in the admin app, cancels one with a reason, or cancels all of them at once with one reason. A moderator cannot.
- The client is refunded in full, through the refund that already follows every `booking.cancelled`. The policy is the same for every venue.
- A booking remembers who cancelled it and why. The client reads it in the cancellation email and in "My bookings"; the owner reads it in the bookings list.
- `booking.cancelled` v1 gains two optional fields, `cancelledBy` and `reason`. Not breaking: events without them stay valid.
- Bookings that have already started cannot be cancelled by an owner or by staff.

Out of scope: partial refunds and cancellation policies per venue, cancelling automatically when a venue is suspended or its owner blocked, rescheduling, and any change to when a client may cancel.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `booking-lifecycle`: cancellation by the owner and by staff, bulk cancellation, a staff list of a venue's bookings, and who cancelled and why on every booking.
- `event-contracts`: `booking.cancelled` v1 may carry `cancelledBy` and `reason`.
- `booking-notifications`: the cancellation email says who cancelled, why, and that a payment is refunded in full; it keeps the venue name and local time after a suspension.
- `api-gateway`: four new routes to Booking.
- `business-console`: the bookings list is no longer read-only.
- `admin-console`: a bookings page per venue with single and bulk cancellation.
- `web-booking`: the client sees who cancelled a booking and why.

## Impact

- **Services:** Booking (migration with two nullable columns, endpoints), Notifications (email text; a migration with a table of known venues), Gateway (routes, OpenAPI document). Payments and Catalog need no code change: they already act on `booking.cancelled`.
- **Packages:** `contracts`, and `api-client` regenerated.
- **Apps:** `business`, `admin`, `web`.
- **Docs:** ADR 0018 on cancellation by the venue or staff; the permission table of ADR 0017; `docs/architecture.md`.
- **Dependencies:** none added.
