# Spec Delta

## ADDED Requirements

### Requirement: User blocking events v1

The version 1 payloads of `user.blocked` and `user.unblocked` SHALL each contain `userId` (UUID), and nothing else.

#### Scenario: Blocked event parses

- **WHEN** an event with `type` `user.blocked`, `version` 1 and data `{userId}` is parsed
- **THEN** parsing succeeds and returns typed data

#### Scenario: Extra payload field

- **WHEN** a `user.unblocked` v1 event's data contains `email`
- **THEN** parsing fails
