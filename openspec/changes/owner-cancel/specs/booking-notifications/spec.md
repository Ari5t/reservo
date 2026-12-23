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
