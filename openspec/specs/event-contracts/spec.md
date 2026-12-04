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
