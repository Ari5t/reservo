# api-gateway

## ADDED Requirements

### Requirement: Idempotency key reaches the upstream

On a route that supports idempotency, the gateway SHALL forward a valid `Idempotency-Key` header to the upstream unchanged, so the upstream can enforce idempotency in its own storage too. On other routes the header SHALL NOT be forwarded.

#### Scenario: Booking receives the key

- **WHEN** a client posts to `POST /bookings` with `Idempotency-Key: k1`
- **THEN** Booking receives the request with `Idempotency-Key: k1`

#### Scenario: Non-idempotent route

- **WHEN** a client sends `Idempotency-Key: k1` on `POST /auth/login`
- **THEN** Auth receives the request without that header
