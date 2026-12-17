# event-contracts

## ADDED Requirements

### Requirement: Payment events v1

The version 1 payloads of `payment.succeeded`, `payment.failed` and `payment.refunded` SHALL each contain `paymentId` and `bookingId` (UUIDs). `payment.succeeded` and `payment.refunded` SHALL also contain `amount` (non-negative integer, minor units) and `currency` (three uppercase letters). `payment.failed` SHALL also contain `reason` (string, at most 200 characters). No payload SHALL contain other fields.

#### Scenario: Succeeded event parses

- **WHEN** a `payment.succeeded` v1 event with `paymentId`, `bookingId`, `amount` 2400 and `currency` `EUR` is parsed
- **THEN** parsing succeeds

#### Scenario: Failed event without reason

- **WHEN** a `payment.failed` v1 event has no `reason`
- **THEN** parsing fails naming `reason`

#### Scenario: Refund with a fractional amount

- **WHEN** a `payment.refunded` v1 event has `amount` 24.5
- **THEN** parsing fails naming `amount`
