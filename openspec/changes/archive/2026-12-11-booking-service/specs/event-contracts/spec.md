# event-contracts

## MODIFIED Requirements

### Requirement: Booking lifecycle events v1

The version 1 payloads of `booking.held`, `booking.confirmed`, `booking.cancelled` and `booking.expired` SHALL each contain `bookingId`, `venueId` and `resourceId` (UUIDs) and `startsAt` and `endsAt` (ISO 8601 UTC timestamps, `endsAt` after `startsAt`). `booking.held` and `booking.confirmed` SHALL also contain `userId` (UUID). `booking.held` SHALL also contain `holdExpiresAt` (ISO 8601 UTC timestamp) and the price fields of "booking.held carries the price". No payload SHALL contain other fields.

#### Scenario: Held event parses

- **WHEN** a `booking.held` v1 event with all its fields, including `holdExpiresAt`, `price` and `currency`, is parsed
- **THEN** parsing succeeds

#### Scenario: Held event without expiry

- **WHEN** a `booking.held` v1 event has no `holdExpiresAt`
- **THEN** parsing fails naming `holdExpiresAt`

#### Scenario: Inverted period

- **WHEN** a `booking.confirmed` v1 event has `endsAt` equal to or before `startsAt`
- **THEN** parsing fails

#### Scenario: Timestamp without UTC designator

- **WHEN** a `booking.cancelled` v1 event has `startsAt` `2027-01-15T18:00:00+01:00`
- **THEN** parsing fails

## ADDED Requirements

### Requirement: booking.held carries the price

`booking.held` v1 SHALL contain `price` (non-negative integer, minor units) and `currency` (three uppercase letters, ISO 4217), so a payment can be created from the event alone.

#### Scenario: Held event without price

- **WHEN** a `booking.held` v1 event has no `price`, or a `price` of `24.5`
- **THEN** parsing fails naming `price`

#### Scenario: Lowercase currency

- **WHEN** a `booking.held` v1 event has `currency` `eur`
- **THEN** parsing fails naming `currency`
