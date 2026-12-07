# event-inbox Specification

## Purpose

Lets a service consume events from the bus safely: each event is checked against its contract, its effects are applied exactly once even though the bus delivers at least once, and a broken message never blocks the ones behind it.

## Requirements

### Requirement: Durable subscription

A consuming service SHALL read from its own durable queue bound to the topic exchange `reservo.events` with the routing keys of the event types it handles. Events published while the service is stopped SHALL be delivered when it starts again.

#### Scenario: Consumer was down

- **GIVEN** Catalog is stopped
- **WHEN** a `booking.confirmed` event is published
- **THEN** after Catalog starts, it processes that event

### Requirement: Exactly-once effects per event

A consumer SHALL apply an event's effects and record the event id in its inbox in one transaction, and SHALL acknowledge the message only after that transaction commits. An event whose id is already in the inbox SHALL be acknowledged without applying its effects again.

#### Scenario: Redelivered event

- **WHEN** the same `booking.confirmed` event (same `eventId`) is delivered twice
- **THEN** its effects are applied once, the inbox holds one row for that id, and both deliveries are acknowledged

#### Scenario: Failure while processing

- **WHEN** the database fails while an event is processed
- **THEN** neither the effects nor the inbox row are stored, the message is not acknowledged, and it is processed again later

### Requirement: Contract validation on consume

A consumer SHALL validate every message against the event contract for its type and version before processing. A message that is not valid JSON, has an unknown type or version, or fails its schema SHALL NOT be processed or retried; it SHALL be moved to a dead-letter queue, and the consumer SHALL go on with the next message. The log entry for it SHALL name the message id and the reason, not the message body.

#### Scenario: Invalid payload

- **WHEN** a message with type `booking.confirmed` arrives whose data has no `resourceId`
- **THEN** it lands in the dead-letter queue, nothing is applied, and the next valid message is processed
