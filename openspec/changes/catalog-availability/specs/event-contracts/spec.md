# Spec Delta

## ADDED Requirements

### Requirement: venue.updated v1

The `venue.updated` version 1 payload SHALL contain `venueId` (UUID) and `revision` (positive integer), and nothing else. Consumers that need venue details SHALL read them through Catalog's API.

#### Scenario: Valid event parses

- **WHEN** an event with `type` `venue.updated`, `version` 1 and data `{venueId, revision: 5}` is parsed
- **THEN** parsing succeeds and returns typed data

#### Scenario: Revision zero

- **WHEN** a `venue.updated` event has `revision` 0
- **THEN** parsing fails

### Requirement: Booking lifecycle events v1

The version 1 payloads of `booking.held`, `booking.confirmed`, `booking.cancelled` and `booking.expired` SHALL each contain `bookingId`, `venueId` and `resourceId` (UUIDs) and `startsAt` and `endsAt` (ISO 8601 UTC timestamps, `endsAt` after `startsAt`). `booking.held` and `booking.confirmed` SHALL also contain `userId` (UUID). `booking.held` SHALL also contain `holdExpiresAt` (ISO 8601 UTC timestamp). No payload SHALL contain other fields.

#### Scenario: Held event parses

- **WHEN** a `booking.held` v1 event with all its fields, including `holdExpiresAt`, is parsed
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
