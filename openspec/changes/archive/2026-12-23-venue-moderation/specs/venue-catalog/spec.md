# Spec Delta

## MODIFIED Requirements

### Requirement: Public reads

Anyone SHALL be able to list active venues (filterable by category, paginated) and read one active venue with its active resources, active services, opening hours, exceptions from today onward and pricing rules. A venue is active when its status is `active` and it is not archived. The owner id SHALL NOT appear in public responses.

#### Scenario: Read a venue

- **WHEN** an anonymous client sends `GET /venues/{id}` for an active venue
- **THEN** the response is `200` with the venue's time zone, currency, resources, services, hours and pricing rules, and no owner id

#### Scenario: Unknown venue

- **WHEN** an anonymous client sends `GET /venues/{id}` for an id that does not exist or is archived
- **THEN** the response is `404`

#### Scenario: Venue that is not active

- **GIVEN** a pending, a rejected and a suspended venue
- **WHEN** an anonymous client lists venues or reads one of them by id
- **THEN** the list contains none of them and the read returns `404`

### Requirement: venue.updated on every change

Every successful change to a venue or anything that belongs to it, whether made by its owner, by staff or because its owner was blocked, SHALL record one `venue.updated` event in the outbox in the same transaction as the change. The venue's revision number SHALL increase by one with each change and appear in the event.

#### Scenario: New pricing rule

- **WHEN** an owner adds a pricing rule to a service of venue V at revision 4
- **THEN** venue V is at revision 5, and the outbox holds one `venue.updated` event for V with revision 5

#### Scenario: Rejected change

- **WHEN** an owner's change is rejected with `400`
- **THEN** no `venue.updated` event is recorded and the revision is unchanged

#### Scenario: Staff approval

- **WHEN** a moderator approves venue V at revision 5
- **THEN** venue V is at revision 6, and the outbox holds one `venue.updated` event for V with revision 6
