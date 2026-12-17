# booking-lifecycle

## ADDED Requirements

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
