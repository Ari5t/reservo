# Spec Delta

## ADDED Requirements

### Requirement: Cancelled by the venue or by Reservo

For a booking cancelled by the venue or by staff, `/bookings` and `/bookings/[id]` SHALL show who cancelled it, the reason as plain text, and that a payment is refunded in full. A booking that the client cancelled SHALL show only its status.

#### Scenario: Venue cancelled

- **GIVEN** a booking cancelled by the owner with the reason "Court flooded"
- **WHEN** the client opens `/bookings`
- **THEN** it shows "Cancelled", that the venue cancelled it, "Court flooded" and that a payment is refunded in full

#### Scenario: Markup in a reason

- **GIVEN** a booking cancelled with the reason `<b>Closed</b>`
- **WHEN** the client opens its page
- **THEN** the reason is shown literally, not as bold text

#### Scenario: Own cancellation

- **GIVEN** a booking the client cancelled
- **WHEN** they open `/bookings`
- **THEN** it shows "Cancelled" and no reason
