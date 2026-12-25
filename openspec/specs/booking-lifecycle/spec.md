# booking-lifecycle Specification

## Purpose

Booking holds a slot for a client, guarantees that one resource never has two overlapping active bookings, moves each booking through its lifecycle, and publishes every state change as an event.

## Requirements

### Requirement: Hold a slot

A client SHALL create a booking with `POST /bookings`, sending `venueId`, `serviceId`, `resourceId`, `startsAt` (with offset) and an `Idempotency-Key` header. Booking SHALL accept it only if Catalog offers that exact slot as free. The booking SHALL take `endsAt`, `price` and `currency` from Catalog, get status `held` and `holdExpiresAt` 10 minutes after creation, and be returned with `201`.

#### Scenario: Free slot is held

- **GIVEN** Catalog offers court A at `2027-01-15T18:00:00+00:00` for 60-minute padel at 2400 EUR minor units
- **WHEN** a client posts that slot with a new `Idempotency-Key`
- **THEN** the response is `201` with status `held`, `endsAt` `2027-01-15T19:00:00Z`, price 2400, currency `EUR` and `holdExpiresAt` 10 minutes after now

#### Scenario: Slot not offered

- **WHEN** a client posts a start that is not on the service's grid, in the past, outside opening hours, or already taken
- **THEN** the response is `409` with problem type `slot-unavailable` and no booking is stored

#### Scenario: Unknown venue or service

- **WHEN** a client posts a `venueId` or `serviceId` that Catalog does not know
- **THEN** the response is `422` and no booking is stored

#### Scenario: Invalid body

- **WHEN** the body misses `startsAt`, has a timestamp without offset, or has an extra field
- **THEN** the response is `400` naming the field

#### Scenario: Missing idempotency key

- **WHEN** the request has no `Idempotency-Key` header
- **THEN** the response is `400`

#### Scenario: Catalog unreachable

- **WHEN** Catalog does not answer within 2 seconds or answers `5xx`
- **THEN** the response is `503` and no booking is stored

#### Scenario: Owner token

- **WHEN** a caller with role `owner` posts a booking
- **THEN** the response is `403`

### Requirement: No overlapping active bookings

The database SHALL reject a second `held` or `confirmed` booking of the same resource whose period overlaps an existing one, using half-open periods. Booking SHALL answer such a rejection with `409` and problem type `slot-unavailable`. `cancelled` and `expired` bookings SHALL NOT block a slot.

#### Scenario: Concurrent attempts on one slot

- **WHEN** 50 different clients post the same free slot at the same time
- **THEN** exactly one gets `201` and the other 49 get `409`

#### Scenario: Touching bookings

- **GIVEN** a held booking of court A from 18:00 to 19:00
- **WHEN** a client books court A from 19:00 to 20:00
- **THEN** the response is `201`

#### Scenario: Released slot can be booked again

- **GIVEN** a booking of court A from 18:00 to 19:00 that was cancelled
- **WHEN** another client books the same slot
- **THEN** the response is `201`

### Requirement: Overdue holds do not block a slot

A `held` booking whose `holdExpiresAt` has passed SHALL NOT block a new booking of an overlapping slot, even if the expiry worker has not processed it yet. Before inserting, Booking SHALL expire overdue holds that overlap the requested period, with their `booking.expired` events, in the same transaction.

#### Scenario: Hold expired but not yet swept

- **GIVEN** a held booking of court A from 18:00 to 19:00 whose hold expired one second ago and is still `held`
- **WHEN** another client books the same slot
- **THEN** the response is `201`, the old booking is `expired`, and both `booking.expired` and `booking.held` are recorded

### Requirement: Idempotent creation

A repeat of `POST /bookings` by the same user with the same `Idempotency-Key` SHALL NOT create a second booking. If the stored booking was created from the same body, the response SHALL be `201` with that booking; if the body differs, the response SHALL be `422`. Keys SHALL be scoped per user.

#### Scenario: Repeat reaches Booking

- **GIVEN** a booking created by user U with key `k1`
- **WHEN** U posts the same body with `k1` again directly to Booking
- **THEN** the response is `201` with the same booking id and one booking exists

#### Scenario: Same key, different slot

- **GIVEN** a booking created by user U with key `k1`
- **WHEN** U posts a different `startsAt` with `k1`
- **THEN** the response is `422`

#### Scenario: Another user, same key

- **WHEN** user V posts with key `k1` that user U already used
- **THEN** V's booking is created on its own

### Requirement: Booking states and transitions

A booking SHALL be in one of `held`, `confirmed`, `cancelled`, `expired`. The only transitions SHALL be `held → confirmed`, `held → cancelled`, `held → expired` and `confirmed → cancelled`. `cancelled` and `expired` SHALL be final. Each transition SHALL be applied only if the booking is still in the expected state, and SHALL record its event in the same transaction.

#### Scenario: Concurrent cancel and expiry

- **WHEN** a client cancels a held booking while the expiry worker expires it
- **THEN** exactly one transition succeeds and exactly one event is recorded

#### Scenario: Final state

- **WHEN** a transition from `expired` to any state is attempted
- **THEN** it is refused and nothing is recorded

### Requirement: Client cancels a booking

A client SHALL cancel their own `held` or `confirmed` booking with `POST /bookings/:id/cancel`, which SHALL return `200` with the booking in status `cancelled` and record `booking.cancelled`. Cancelling an already `cancelled` booking SHALL return `200` with no new event. Cancelling an `expired` booking SHALL return `409`. Another user's booking SHALL be `404`.

#### Scenario: Cancel a hold

- **WHEN** the owner of a held booking cancels it
- **THEN** the response is `200` with status `cancelled` and `booking.cancelled` is recorded

#### Scenario: Cancel twice

- **WHEN** the client cancels the same booking again
- **THEN** the response is `200` with status `cancelled` and no second event is recorded

#### Scenario: Cancel an expired hold

- **WHEN** the client cancels a booking that is `expired`
- **THEN** the response is `409`

#### Scenario: Someone else's booking

- **WHEN** a client cancels a booking of another user
- **THEN** the response is `404`

### Requirement: Hold expiry

A background worker SHALL move every `held` booking whose `holdExpiresAt` has passed to `expired` and record `booking.expired`, within 30 seconds of expiry. Several Booking instances SHALL be able to run the worker at once without expiring a booking twice.

#### Scenario: Unpaid hold expires

- **GIVEN** a held booking whose hold expires at T
- **WHEN** 30 seconds after T have passed
- **THEN** the booking is `expired` and exactly one `booking.expired` is recorded

#### Scenario: Two workers

- **GIVEN** 20 overdue holds
- **WHEN** two workers run at the same time
- **THEN** all 20 are `expired` and exactly 20 `booking.expired` events are recorded

### Requirement: Read own bookings

`GET /bookings` SHALL return the caller's bookings in every state, newest first, with keyset pagination (`limit` up to 50, `cursor`). `GET /bookings/:id` SHALL return the caller's booking or `404` for an unknown id or another user's booking. Each booking SHALL show `id`, `venueId`, `serviceId`, `resourceId`, `startsAt`, `endsAt`, `status`, `holdExpiresAt`, `price`, `currency`, `createdAt`, `cancelledBy` and `cancelReason`.

#### Scenario: List is private

- **GIVEN** users U and V each have two bookings
- **WHEN** U calls `GET /bookings`
- **THEN** exactly U's two bookings are returned, newest first

#### Scenario: Paging

- **GIVEN** a user with 3 bookings
- **WHEN** they call `GET /bookings?limit=2` and then follow `nextCursor`
- **THEN** they get all 3 bookings once, and the second page has `nextCursor` null

#### Scenario: Cancelled by the venue

- **GIVEN** the owner cancelled U's booking with the reason "Court flooded"
- **WHEN** U reads it
- **THEN** it has `cancelledBy` `owner` and `cancelReason` "Court flooded"

### Requirement: Lifecycle events

Every state change SHALL record its `booking.*` v1 event through the outbox in the same transaction as the change: `booking.held` on creation, `booking.cancelled` on cancellation and `booking.expired` on expiry. A failed request SHALL record no event.

#### Scenario: Catalog sees the hold

- **GIVEN** Booking and Catalog are running with the relay
- **WHEN** a client holds a slot
- **THEN** Catalog's availability stops offering that slot

#### Scenario: Rejected booking records nothing

- **WHEN** a booking is rejected with `409`
- **THEN** the outbox has no new row

### Requirement: Payment confirms a hold

On `payment.succeeded`, Booking SHALL move the booking from `held` to `confirmed` and record `booking.confirmed`, also when its hold time has passed but it is still `held`. When the booking is no longer `held`, Booking SHALL change nothing and record nothing. Each payment event SHALL be applied at most once.

#### Scenario: Paid in time

- **GIVEN** a held booking B
- **WHEN** `payment.succeeded` for B is consumed
- **THEN** B is `confirmed` and one `booking.confirmed` is recorded

#### Scenario: Paid after expiry

- **GIVEN** booking B is `expired`
- **WHEN** `payment.succeeded` for B is consumed
- **THEN** B stays `expired` and no event is recorded

#### Scenario: Redelivered payment

- **WHEN** the same `payment.succeeded` event is delivered twice
- **THEN** exactly one `booking.confirmed` is recorded

### Requirement: Failed payment releases the slot

On `payment.failed`, Booking SHALL move the booking from `held` to `cancelled` and record `booking.cancelled`. When the booking is no longer `held`, Booking SHALL change nothing.

#### Scenario: Card declined

- **GIVEN** a held booking B
- **WHEN** `payment.failed` for B is consumed
- **THEN** B is `cancelled`, one `booking.cancelled` is recorded, and the slot can be booked again

### Requirement: Venue bookings for the owner

An owner SHALL be able to list the bookings of a venue they own, in every status. The list SHALL hold bookings that start at or after `from`, or after the request time when `from` is absent. It SHALL be ordered by start time, then id, paged by an opaque cursor. Other roles SHALL get `403`.

#### Scenario: Upcoming bookings in order

- **GIVEN** owner O owns venue V with bookings starting at 18:00 (confirmed) and 10:00 (held) tomorrow, and one that started yesterday
- **WHEN** O requests V's bookings without `from`
- **THEN** the response lists the 10:00 and then the 18:00 booking, with their statuses, and not yesterday's

#### Scenario: Next page

- **GIVEN** V has 3 bookings after `from`
- **WHEN** O requests them with `limit=2`, then with the returned cursor
- **THEN** the first page holds the 2 earliest and a cursor, and the second page holds the third and a null cursor

#### Scenario: Client token

- **WHEN** a client requests V's bookings
- **THEN** the response is `403`

### Requirement: Venue ownership is checked with Catalog

Booking SHALL ask Catalog whether the caller owns the venue, using the caller's token, before listing. A venue that is unknown or owned by someone else SHALL answer `404`. When Catalog is unreachable or fails, the answer SHALL be `503`, and no bookings SHALL be returned.

#### Scenario: Someone else's venue

- **GIVEN** venue V is owned by owner P
- **WHEN** owner O requests V's bookings
- **THEN** the response is `404`

#### Scenario: Catalog down

- **GIVEN** Catalog does not answer
- **WHEN** owner O requests V's bookings
- **THEN** the response is `503`

### Requirement: Owner cancels a booking

An owner SHALL cancel a `held` or `confirmed` booking of a venue they own, if it has not started, with `POST /owner/venues/:venueId/bookings/:bookingId/cancel` and a `reason` of 1 to 500 characters after trimming. The response SHALL be `200` with the booking in status `cancelled`, and `booking.cancelled` SHALL be recorded. Ownership SHALL be checked with Catalog as for the venue's bookings list.

#### Scenario: Owner cancels a confirmed booking

- **GIVEN** owner O owns venue V with a confirmed booking B tomorrow
- **WHEN** O cancels B with the reason "Court flooded"
- **THEN** the response is `200` with status `cancelled`, `cancelledBy` `owner` and `cancelReason` "Court flooded"
- **AND** one `booking.cancelled` with the same two values is recorded, and the slot can be booked again

#### Scenario: Blank reason

- **WHEN** O cancels B with the reason " " or without one
- **THEN** the response is `400` naming `reason`, and B stays confirmed

#### Scenario: Someone else's venue

- **WHEN** an owner cancels a booking of a venue they do not own
- **THEN** the response is `404` and nothing changes

#### Scenario: Booking of another venue

- **GIVEN** O owns venue V, and booking C belongs to a venue of another owner
- **WHEN** O cancels C through V's address
- **THEN** the response is `404` and C is unchanged

#### Scenario: Catalog down

- **GIVEN** Catalog does not answer
- **WHEN** O cancels B
- **THEN** the response is `503` and B stays confirmed

### Requirement: Staff cancel a booking

A superadmin or an admin SHALL cancel a `held` or `confirmed` booking of any venue, if it has not started, with `POST /admin/venues/:venueId/bookings/:bookingId/cancel` and a `reason` under the same rules as an owner. It SHALL work without Catalog. Every other role SHALL get `403`.

#### Scenario: Admin cancels

- **GIVEN** a confirmed booking B of a suspended venue V
- **WHEN** an admin cancels B with the reason "Venue closed"
- **THEN** the response is `200` with status `cancelled`, `cancelledBy` `staff` and `cancelReason` "Venue closed"

#### Scenario: Moderator

- **WHEN** a moderator cancels B
- **THEN** the response is `403` and B stays confirmed

### Requirement: Bookings that can no longer be cancelled

When an owner or staff cancel a booking that is already `cancelled`, the response SHALL be `200` with the booking as it is, with no new event. An `expired` booking SHALL answer `409` with problem type `booking-expired`, and a booking whose start has passed SHALL answer `409` with problem type `booking-started`.

#### Scenario: Client was first

- **GIVEN** the client has cancelled B
- **WHEN** the owner cancels B with a reason
- **THEN** the response is `200`, `cancelledBy` is still `client`, and no second event is recorded

#### Scenario: Game under way

- **GIVEN** a confirmed booking that started a minute ago
- **WHEN** the owner cancels it
- **THEN** the response is `409` with problem type `booking-started` and it stays confirmed

### Requirement: Staff cancel a venue's future bookings

`POST /admin/venues/:venueId/bookings/cancel` with a `reason` SHALL cancel every `held` or `confirmed` booking of the venue that has not started, record one `booking.cancelled` for each, and answer `200` with the number it cancelled. It SHALL be for a superadmin and an admin only. A repeat SHALL cancel only what is left, so a run that was cut short can be finished by repeating it.

#### Scenario: Blocked owner's venue

- **GIVEN** venue V with 2 confirmed and 1 held booking tomorrow, one confirmed booking that ended yesterday, one expired hold, and another venue with a booking tomorrow
- **WHEN** an admin cancels V's future bookings with the reason "Venue closed"
- **THEN** the response is `200` with `cancelled` 3, exactly 3 `booking.cancelled` events are recorded with that reason, and the other bookings are unchanged

#### Scenario: More than one batch

- **GIVEN** a venue with 250 confirmed future bookings
- **WHEN** an admin cancels them
- **THEN** all 250 are `cancelled` with exactly 250 events

#### Scenario: Repeat

- **WHEN** the admin repeats the request
- **THEN** the response is `200` with `cancelled` 0 and no event is recorded

#### Scenario: Client cancels at the same time

- **WHEN** a client cancels one of the bookings while the bulk cancellation runs
- **THEN** that booking has exactly one `booking.cancelled` event

### Requirement: Venue bookings for staff

A superadmin or an admin SHALL list the bookings of any venue with `GET /admin/venues/:venueId/bookings`, with the same parameters, order and paging as the owner's list. It SHALL work without Catalog. Every other role SHALL get `403`.

#### Scenario: Suspended venue

- **GIVEN** a suspended venue with two bookings tomorrow
- **WHEN** an admin lists its bookings
- **THEN** both are returned, the earlier one first

#### Scenario: Owner token

- **WHEN** an owner calls the staff list
- **THEN** the response is `403`

### Requirement: Who cancelled and why

A booking cancelled by a person SHALL keep who did it (`client`, `owner` or `staff`) and the reason, if one was given, and its `booking.cancelled` event SHALL carry the same. It SHALL NOT keep or show which staff account did it. For a booking cancelled by a failed payment, or before this was recorded, both SHALL be absent from the event and `null` on the booking.

#### Scenario: Client cancels

- **WHEN** a client cancels their booking
- **THEN** the booking has `cancelledBy` `client` and `cancelReason` null, and the event has `cancelledBy` `client` and no `reason`

#### Scenario: Card declined

- **WHEN** a held booking is cancelled by `payment.failed`
- **THEN** its `cancelledBy` and `cancelReason` are null, and the event has neither field
