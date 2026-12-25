# event-contracts Specification

## Purpose

Gives producers and consumers of Reservo events one shared, versioned definition of every event, so both sides agree on its shape and can reject what does not match.

## Requirements

### Requirement: Event envelope

Every event SHALL have the envelope fields `eventId` (UUID), `type` (dot-separated name), `version` (positive integer), `occurredAt` (ISO 8601 UTC timestamp) and `data` (the type-specific payload).

#### Scenario: Envelope is enforced

- **WHEN** an event without `eventId` is parsed with any event schema
- **THEN** parsing fails and names the missing field

### Requirement: user.registered v1

The `user.registered` version 1 payload SHALL contain `userId` (UUID), `email` (lowercase email) and `role` (`client`, `owner` or `operator`), and nothing else.

#### Scenario: Valid event parses

- **WHEN** an event with `type` `user.registered`, `version` 1 and data `{userId, email, role: "client"}` is parsed
- **THEN** parsing succeeds and returns typed data

#### Scenario: Unknown role

- **WHEN** a `user.registered` event has `role` `admin`
- **THEN** parsing fails

#### Scenario: Extra payload field

- **WHEN** a `user.registered` event's data contains `passwordHash`
- **THEN** parsing fails

### Requirement: Schemas are the single source for producers and consumers

Producers SHALL validate an event with its contract schema before recording it, and consumers SHALL validate with the same schema before processing. TypeScript types for events SHALL be derived from the schemas, not written by hand.

#### Scenario: Producer and consumer share one definition

- **WHEN** a reviewer looks for the definition of `user.registered`
- **THEN** there is exactly one schema, in the contracts package, and both the outbox writer and any consumer import it

### Requirement: Breaking changes get a new version

A change that removes or renames a payload field, or changes its type, SHALL be published as a new `version` of the event type. The previous version's schema SHALL remain available until no producer emits it.

#### Scenario: Field rename

- **WHEN** a later change renames `email` in `user.registered`
- **THEN** it adds `user.registered` version 2 and keeps version 1

### Requirement: venue.updated v1

The `venue.updated` version 1 payload SHALL contain `venueId` (UUID) and `revision` (positive integer), and nothing else. Consumers that need venue details SHALL read them through Catalog's API.

#### Scenario: Valid event parses

- **WHEN** an event with `type` `venue.updated`, `version` 1 and data `{venueId, revision: 5}` is parsed
- **THEN** parsing succeeds and returns typed data

#### Scenario: Revision zero

- **WHEN** a `venue.updated` event has `revision` 0
- **THEN** parsing fails

### Requirement: Booking lifecycle events v1

The version 1 payloads of `booking.held`, `booking.confirmed`, `booking.cancelled` and `booking.expired` SHALL each contain `bookingId`, `venueId` and `resourceId` (UUIDs) and `startsAt` and `endsAt` (ISO 8601 UTC timestamps, `endsAt` after `startsAt`). `booking.held` and `booking.confirmed` SHALL also contain `userId` (UUID). `booking.held` SHALL also contain `holdExpiresAt` (ISO 8601 UTC timestamp). Other fields SHALL be refused, except those that another requirement here adds to an event.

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

### Requirement: booking.held carries the price

`booking.held` v1 SHALL contain `price` (non-negative integer, minor units) and `currency` (three uppercase letters, ISO 4217), so a payment can be created from the event alone.

#### Scenario: Held event without price

- **WHEN** a `booking.held` v1 event has no `price`, or a `price` of `24.5`
- **THEN** parsing fails naming `price`

#### Scenario: Lowercase currency

- **WHEN** a `booking.held` v1 event has `currency` `eur`
- **THEN** parsing fails naming `currency`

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

### Requirement: User blocking events v1

The version 1 payloads of `user.blocked` and `user.unblocked` SHALL each contain `userId` (UUID), and nothing else.

#### Scenario: Blocked event parses

- **WHEN** an event with `type` `user.blocked`, `version` 1 and data `{userId}` is parsed
- **THEN** parsing succeeds and returns typed data

#### Scenario: Extra payload field

- **WHEN** a `user.unblocked` v1 event's data contains `email`
- **THEN** parsing fails

### Requirement: booking.cancelled says who and why

`booking.cancelled` v1 MAY contain `cancelledBy` (`client`, `owner` or `staff`) and `reason` (string, 1 to 500 characters). Both SHALL be optional, so events recorded before they existed stay valid.

#### Scenario: Cancelled by the owner

- **WHEN** a `booking.cancelled` v1 event with `cancelledBy` `owner` and `reason` "Court flooded" is parsed
- **THEN** parsing succeeds

#### Scenario: Cancelled event from before the new fields

- **WHEN** a `booking.cancelled` v1 event has neither `cancelledBy` nor `reason`
- **THEN** parsing succeeds

#### Scenario: Unknown canceller

- **WHEN** a `booking.cancelled` v1 event has `cancelledBy` `robot`
- **THEN** parsing fails naming `cancelledBy`
