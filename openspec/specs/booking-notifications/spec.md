# booking-notifications Specification

## Purpose

Notifications tells a client by email when their booking is confirmed or cancelled. In phase 1 an email is "sent" by recording it and writing it to the log.

## Requirements

### Requirement: Confirmation email

On `booking.confirmed`, Notifications SHALL send one email to the booking's user. The email SHALL have the subject `Booking confirmed`. Its body SHALL name the venue, the start and end in the venue's local time with the time zone, and the booking id.

#### Scenario: Paid booking

- **GIVEN** user U registered with `client@reservo.local`
- **AND** venue "Padel Club Lisboa" in `Europe/Lisbon`
- **WHEN** `booking.confirmed` for U's booking from `2027-01-15T18:00:00Z` to `19:00:00Z` is consumed
- **THEN** one email to `client@reservo.local` is logged with subject `Booking confirmed`, "Padel Club Lisboa" and `18:00–19:00 Europe/Lisbon`

### Requirement: Cancellation email

On `booking.cancelled`, Notifications SHALL send one email with the subject `Booking cancelled` to the user who held the booking. The body SHALL name the venue, the local start and end, and the booking id. When the venue or Reservo staff cancelled, the body SHALL also say which of them did, give the reason, and say that a payment is refunded in full.

#### Scenario: Client cancels

- **GIVEN** `booking.held` for booking B of user U was consumed
- **WHEN** `booking.cancelled` for B is consumed
- **THEN** one email to U's address is logged with subject `Booking cancelled`

#### Scenario: Owner cancels

- **GIVEN** `booking.held` for booking B of user U was consumed
- **WHEN** `booking.cancelled` for B with `cancelledBy` `owner` and `reason` "Court flooded" is consumed
- **THEN** the email says that the venue cancelled the booking, contains "Court flooded" and says that a payment is refunded in full

#### Scenario: Staff cancel

- **WHEN** `booking.cancelled` for B with `cancelledBy` `staff` and `reason` "Venue closed" is consumed
- **THEN** the email says that Reservo cancelled the booking and contains "Venue closed"

### Requirement: One email per booking and kind

A booking SHALL get at most one confirmation and at most one cancellation email, also when an event is delivered more than once.

#### Scenario: Redelivered confirmation

- **WHEN** the same `booking.confirmed` event is delivered twice
- **THEN** exactly one confirmation email is stored and logged

### Requirement: Unknown recipient

When the user's email or the booking's user is unknown, Notifications SHALL log a warning naming the booking id and SHALL NOT retry the event. The warning SHALL contain no email address.

#### Scenario: User registered before Notifications ran

- **GIVEN** no `user.registered` for user U was ever consumed
- **WHEN** `booking.confirmed` for U's booking is consumed
- **THEN** no email is stored, a warning names the booking, and the event is acknowledged

#### Scenario: Cancellation without a seen hold

- **WHEN** `booking.cancelled` for a booking whose `booking.held` was never consumed arrives
- **THEN** no email is stored and a warning names the booking

### Requirement: Venue details from Catalog

Notifications SHALL read the venue's name and time zone from Catalog's public venue API.

- **Catalog unreachable or answering `5xx`:** the event SHALL be processed again later.
- **Venue not public (`404`):** the email SHALL use the name and time zone that an earlier email of that venue used. Without one, it SHALL be sent without a venue name, with times in UTC.

#### Scenario: Catalog down

- **GIVEN** Catalog does not answer
- **WHEN** `booking.confirmed` is consumed
- **THEN** no email is stored yet, and the email is stored and logged once Catalog answers

#### Scenario: Venue suspended after the confirmation

- **GIVEN** B's confirmation email named "Padel Club Lisboa" in `Europe/Lisbon`, and Catalog now answers `404` for the venue
- **WHEN** `booking.cancelled` for B is consumed
- **THEN** the email names "Padel Club Lisboa" and gives the time in `Europe/Lisbon`

#### Scenario: Archived venue

- **GIVEN** Catalog answers `404` for the venue, and no earlier email named it
- **WHEN** `booking.confirmed` is consumed
- **THEN** the email is logged with times in UTC and no venue name
