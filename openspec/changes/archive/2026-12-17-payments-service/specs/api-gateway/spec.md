# api-gateway

## ADDED Requirements

### Requirement: Route-specific request headers

A route MAY name extra request headers that the gateway forwards to its upstream unchanged. No other route SHALL forward them.

#### Scenario: Webhook signature reaches Payments

- **WHEN** a request to `POST /payments/webhooks/stripe` carries `Stripe-Signature`
- **THEN** Payments receives the header and the body bytes unchanged

#### Scenario: Signature header elsewhere

- **WHEN** a request to `POST /bookings` carries `Stripe-Signature`
- **THEN** Booking receives the request without that header
