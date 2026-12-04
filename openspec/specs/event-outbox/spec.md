# event-outbox Specification

## Purpose

Guarantees that a service's state change and the events describing it are recorded together, and that recorded events reach the message bus at least once, even across crashes and restarts.

## Requirements

### Requirement: Atomic event recording

A service SHALL record an event in its own `outbox` table in the same database transaction as the state change the event describes. If the transaction rolls back, neither the state change nor the event SHALL persist.

#### Scenario: Registration and event commit together

- **WHEN** a user registers successfully
- **THEN** the `users` row and one `user.registered` outbox row exist, written by the same transaction

#### Scenario: Failure rolls back both

- **WHEN** writing the outbox row fails during registration
- **THEN** the request fails and no user row exists for that email

### Requirement: Events are validated before recording

An event SHALL be validated against its contract schema before it is written to the outbox. An invalid event SHALL abort the transaction.

#### Scenario: Invalid payload

- **WHEN** code tries to record a `user.registered` event without `userId`
- **THEN** recording throws a validation error and the surrounding transaction rolls back

### Requirement: At-least-once relay

A relay SHALL publish every unpublished outbox event to the topic exchange `reservo.events`, with the event type as the routing key, the event id as the message id and persistent delivery. It SHALL mark an event as published only after the broker confirms it.

#### Scenario: Recorded event reaches the bus

- **GIVEN** a queue bound to `reservo.events` with routing key `user.registered`
- **WHEN** a user registers
- **THEN** the queue receives one message whose body matches the `user.registered` schema and whose message id equals the outbox event id, and the outbox row gets a `published_at` time

#### Scenario: Broker unavailable

- **GIVEN** RabbitMQ is down
- **WHEN** a user registers
- **THEN** registration still succeeds, the event stays unpublished, and it is published after RabbitMQ comes back

### Requirement: Concurrent relays do not double-claim

Two relay instances running against the same database SHALL NOT claim the same outbox row at the same time.

#### Scenario: Two relays, one batch

- **GIVEN** ten unpublished events and two relay instances polling at the same time
- **WHEN** both run one cycle
- **THEN** each event is claimed by exactly one instance

### Requirement: Publish order per service

A single relay instance SHALL publish a service's events in the order they were recorded. Order across concurrent relay instances is not guaranteed, so consumers SHALL NOT depend on it.

#### Scenario: Two events in order

- **WHEN** two users register one after the other
- **THEN** their `user.registered` messages arrive in the same order
