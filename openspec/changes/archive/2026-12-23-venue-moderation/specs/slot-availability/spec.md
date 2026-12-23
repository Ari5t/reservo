# Spec Delta

## MODIFIED Requirements

### Requirement: Availability request checks

The range SHALL be at most 14 days, and `to` SHALL NOT be before `from`; otherwise the response SHALL be `400`. Unknown or archived venues, venues whose status is not `active`, unknown or archived services and resources, and a resource the service does not run on, SHALL return `404`.

#### Scenario: Range too long

- **WHEN** a client requests a range of 15 days
- **THEN** the response is `400` naming `to`

#### Scenario: Resource the service does not use

- **WHEN** a client passes a `resourceId` of the venue that the service does not run on
- **THEN** the response is `404`

#### Scenario: Pending venue

- **GIVEN** a pending venue with a court, a service and opening hours
- **WHEN** a client requests its availability
- **THEN** the response is `404`

### Requirement: Availability cache

Availability answers MAY be cached for up to 30 seconds. After Catalog has processed a booking event that changes a resource's busy time, or committed an owner change to the venue or a change of its status, the next availability request SHALL reflect that change without waiting for the cache to expire. If the cache is unavailable, the endpoint SHALL still answer correctly from the database.

#### Scenario: Confirmed booking invalidates the cache

- **GIVEN** a client has just requested availability, so the answer is cached, and it includes court 1 at `18:00–19:30`
- **WHEN** `booking.confirmed` for court 1 at `18:00–19:30` is published and Catalog processes it
- **THEN** the next availability request, well within 30 seconds, no longer offers that slot

#### Scenario: Cancellation frees the slot

- **GIVEN** the slot is busy and the answer is cached
- **WHEN** `booking.cancelled` for that booking is processed
- **THEN** the next availability request offers the slot again

#### Scenario: Owner change invalidates the cache

- **GIVEN** a cached availability answer
- **WHEN** the owner adds a closure for that date
- **THEN** the next availability request for that date has no slots

#### Scenario: Suspension invalidates the cache

- **GIVEN** a cached availability answer
- **WHEN** an admin suspends the venue, or Catalog processes `user.blocked` for its owner
- **THEN** the next availability request returns `404`

#### Scenario: Redis is down

- **GIVEN** Redis is stopped
- **WHEN** a client requests availability
- **THEN** the response is `200` with correct slots
