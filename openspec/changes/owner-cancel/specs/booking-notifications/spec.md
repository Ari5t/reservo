# Spec Delta

## MODIFIED Requirements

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
