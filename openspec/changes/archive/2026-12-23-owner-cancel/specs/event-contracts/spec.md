# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
