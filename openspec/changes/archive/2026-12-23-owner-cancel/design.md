# Design

## Context

See proposal.md for motivation. What exists and shapes the approach:

- `transition()` in Booking moves a row only from an allowed state and records the event in the same transaction. Its `scope` argument already narrows the row, for example to one user.
- Payments refunds in full on any `booking.cancelled` of a paid booking, exactly once, and cancels an unpaid Intent. Catalog frees the slot on the same event.
- Every consumer parses events with a strict schema and sends what it cannot parse to its dead-letter queue.
- The gateway gives an upstream 10 seconds.
- `CatalogClient.assertOwner` checks ownership with the caller's token.

## Goals / Non-Goals

**Goals:**

- One cancellation path for the client, the owner and staff.
- A bulk cancellation that is safe to repeat after any failure.

**Non-Goals:**

- Progress reporting or a job queue for the bulk action.
- An audit log of staff actions.

## Decisions

### D1. Extend `booking.cancelled` v1 with optional fields

`cancelledBy` and `reason` are optional in v1. The contract rules require a new version only for removed, renamed or retyped fields, and events already in an outbox stay valid. A v2 would make all three consumers handle two versions for no gain. The strict schemas do mean that a consumer running older code would dead-letter the new event; see Risks.

Alternative: Notifications asks Booking for the reason. Rejected: services talk through events, and this adds a call that can fail.

### D2. Two nullable columns on `bookings`

`cancelled_by` (`client`, `owner`, `staff`) and `cancel_reason`, written by the same update that sets the status. `transition()` takes them as an optional argument, stores them, and puts them into the event, so the row and the event cannot disagree. The JSON shows them as `cancelledBy` and `cancelReason`, both nullable. No backfill: older cancellations stay unknown.

The staff account is not stored. Showing it to a client or an owner would leak it, and an audit log is a separate change.

### D3. One service method, two controllers

`cancelForVenue(venueId, bookingId, by, reason)` runs `transition` with the scope "this venue and not started". When nothing moved, it reads the row by booking and venue and picks the answer: none is `404`, `expired` is `409 booking-expired`, `cancelled` is `200` unchanged, anything else has started and is `409 booking-started`.

The owner controller calls `assertOwner` first. The staff controller has its own role guard and never calls Catalog, so an admin can act while Catalog is down or the venue is archived. The list is split the same way: `listForVenue` loses the ownership check, which moves to the owner controller's path.

The venue is in the staff address too, although the booking id alone would do. Both routes then share one method and one scope, and an id from the wrong venue is a `404` for both.

### D4. No cancellation after the start, for owners and staff

The start is compared with the service's clock inside the update, so a booking cannot start between a check and the write. A refund for a game that was played is a dispute, not a cancellation.

The client's own route has no such rule today and this change leaves it alone; see Open Questions.

### D5. Bulk cancellation in committed batches

The request loops over batches of 100: select the venue's `held` and `confirmed` future rows ordered by id `FOR UPDATE`, update them, record one event each, commit. It stops at the first batch that is not full, like the expiry worker, and answers with the total. A concurrent client cancellation is settled by the row lock and the status condition in the update.

If a request is cut off, what is committed stays, with its events, and a repeat finishes the rest. The admin app says so on a timeout. Alternatives rejected: one transaction for all rows, which locks them all and loses everything on a timeout; a background job, which needs a status to poll for an action used a few times a year on some hundreds of rows.

The endpoint takes no `Idempotency-Key`: a repeat is already harmless.

### D6. The bulk action does not require a suspended venue

An admin may want to clear a venue that stays open, for example after a storm. The dialog warns when the venue is active instead of refusing. Suspending first is the way to stop new bookings; a hold that Catalog approved just before the suspension can still arrive, and repeating the action catches it.

### D7. Email wording does not depend on the payment

Notifications does not know whether the client had paid. The text reads "If you have paid, the full amount will be refunded", which is true for a hold and for a confirmed booking.

### D7a. Notifications remembers a venue it has named

Added in review. Catalog's public API answers `404` for a suspended venue, so cancelling after a suspension, the main use of the bulk action, sent emails without a venue name and in UTC. Notifications now stores the name and time zone of each venue it looks up and falls back to them. Every paid booking had a confirmation email, so its venue is known. A hold at a venue that never had an email still gets the old fallback. Exposing hidden venues from Catalog was rejected: its public API must not show them.

### D8. Screens

- **Business:** a `CancelBooking` dialog in the row, on the existing `useForm`, `TextField` and `Dialog`. The result message lives above the table, because the row's button is gone after a successful cancellation.
- **Admin:** a new page under the venue, for `superadmin` and `admin`, with the paging of the venues list. One dialog component serves both the single and the bulk cancellation.
- **Web:** one line under the status in the list and in the booking summary.

No new Solune component is needed, so there is no new story. Every new page and open dialog gets an axe check in the end-to-end tests, as before.

### D9. ADR 0018

It records the additive event change (D1), the full refund without a policy, and the committed batches (D5). The permission table of ADR 0017 gets a row: "Cancel bookings": superadmin and admin yes, moderator no.

## Risks / Trade-offs

- [A consumer on older code dead-letters the new `booking.cancelled`, so a client is not refunded] → Deploy Payments, Catalog and Notifications before Booking. Locally, restart all services together. The ADR says so.
- [A bulk cancellation sends hundreds of refunds to Stripe] → Payments handles one event at a time and retries failures, so they are spread out. Refunds may take minutes to finish.
- [A reason is free text that a client reads] → Limited to 500 characters and shown as plain text; the dialogs say that the client sees it.
- [An owner blocked a moment ago can cancel until the access token expires] → Accepted in ADR 0017. It only gives money back to clients.

## Migration Plan

One additive migration in Booking and one in Notifications. Deploy the consumers, then Booking, then the gateway and the apps. To roll back, return Booking to the old code first; the nullable columns can stay.

## Open Questions

- Should a client also be refused after the start? Today `POST /bookings/:id/cancel` cancels and refunds a booking that has already been played. The answer does not change anything here: it would be a separate one-line rule in the client's route.
