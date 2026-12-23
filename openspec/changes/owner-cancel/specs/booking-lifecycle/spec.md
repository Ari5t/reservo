# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
