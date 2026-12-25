## ADDED Requirements

### Requirement: Pages cannot be framed

Every page of the public site except the widget pages under `/embed` SHALL forbid framing by every origin, so that no other site can trick a signed-in client into holding, paying for or cancelling a booking.

#### Scenario: Framed booking page

- **WHEN** `/`, `/login`, `/venues/[id]` or `/bookings` is requested
- **THEN** the response has `Content-Security-Policy: frame-ancestors 'none'`
