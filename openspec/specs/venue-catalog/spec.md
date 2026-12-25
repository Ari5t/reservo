# venue-catalog Specification

## Purpose

Describes what can be booked: venues, the resources inside them, the services offered on those resources, when the venue is open and what each service costs at each time. Owners manage their own venues; everyone can read them.

## Requirements

### Requirement: Generic venue model

A venue SHALL have a name, a category, an IANA time zone, an ISO 4217 currency, an owner (a user id) and free-form `attributes`. A resource SHALL belong to one venue and have a name and free-form `attributes`. No core field SHALL be specific to one category; category-specific details SHALL live in `attributes`.

#### Scenario: Court details live in attributes

- **WHEN** an owner creates a resource with `attributes` `{"surface": "artificial-grass", "indoor": true}`
- **THEN** the resource is stored and returned with those attributes unchanged

#### Scenario: Unknown time zone

- **WHEN** an owner creates a venue with time zone `Mars/Olympus`
- **THEN** the response is `400` naming the `timeZone` field

### Requirement: Services

A service SHALL belong to one venue and have a name, a duration in minutes, a start step in minutes (default 30), a capacity (positive integer), a base price in minor currency units and the list of the venue's resources it runs on.

#### Scenario: Service on another venue's resource

- **WHEN** an owner creates a service that lists a resource of a different venue
- **THEN** the response is `400` and no service is created

### Requirement: Weekly opening hours

A venue SHALL have weekly opening hours: for each weekday, zero or more non-overlapping intervals in local wall-clock time from `00:00` to `24:00`, with the start before the end. A weekday with no intervals is closed. Setting the opening hours SHALL replace the previous ones as a whole.

#### Scenario: Split day

- **WHEN** an owner sets Monday to `07:00–12:00` and `15:00–23:00`
- **THEN** reading the venue returns exactly those two intervals for Monday

#### Scenario: Overlapping intervals

- **WHEN** an owner sets Tuesday to `08:00–14:00` and `13:00–20:00`
- **THEN** the response is `400` and the previous opening hours are unchanged

#### Scenario: Interval past midnight

- **WHEN** an owner sets Friday to `18:00–02:00`
- **THEN** the response is `400`

### Requirement: Schedule exceptions

An owner SHALL be able to add an exception for a local date, either for the whole venue or for one resource. An exception either closes the venue or resource for that date or replaces that date's opening hours with its own intervals. A resource exception SHALL replace that resource's hours for that date, except that a venue-wide closure always wins. Removing an exception SHALL restore the regular hours.

#### Scenario: Holiday closure

- **GIVEN** a venue open every day
- **WHEN** an owner adds a venue-wide closure for 2026-12-25
- **THEN** reading the venue lists that exception, and the venue is treated as closed on that date

#### Scenario: Court maintenance

- **WHEN** an owner adds a closure on 2026-12-10 for court 2 only
- **THEN** only court 2 is treated as closed on that date; the venue's other courts keep their hours

### Requirement: Pricing rules

An owner SHALL be able to add pricing rules to a service. A rule SHALL name the weekdays, a local time window and the price for the service's full duration in minor currency units. Two rules of the same service SHALL NOT overlap on the same weekday. Outside every rule, the service's base price applies.

#### Scenario: Weekday evening peak

- **WHEN** an owner adds a rule for Monday to Friday, `18:00–22:00`, price 60000 on a 90-minute service with base price 42000
- **THEN** reading the service returns the rule with those values

#### Scenario: Overlapping rules

- **GIVEN** a rule for Monday, `18:00–22:00`
- **WHEN** an owner adds a rule for Monday, `21:00–23:00` on the same service
- **THEN** the response is `409` and the existing rule is unchanged

### Requirement: Owner-only management

Creating, updating and archiving venues, resources, services, opening hours, exceptions and pricing rules SHALL require a valid access token with role `owner`. A new venue's owner SHALL be the caller. An owner SHALL be able to change only venues they own; a venue owned by someone else SHALL be answered as `404`, so its existence is not revealed. Catalog SHALL verify the access token itself and SHALL NOT trust any identity header.

#### Scenario: Client tries to create a venue

- **WHEN** a user with role `client` sends `POST /venues`
- **THEN** the response is `403` and no venue is created

#### Scenario: Owner edits another owner's venue

- **GIVEN** a venue owned by owner A
- **WHEN** owner B sends `PATCH /venues/{id}` for it
- **THEN** the response is `404` and the venue is unchanged

#### Scenario: Missing token

- **WHEN** a request without `Authorization` reaches a management endpoint of Catalog directly, bypassing the gateway
- **THEN** the response is `401`

### Requirement: Archiving instead of deleting

Venues, resources and services SHALL be archived, not deleted. An archived item SHALL disappear from public reads and availability but stay readable to its owner. Exceptions and pricing rules MAY be deleted.

#### Scenario: Archived court

- **WHEN** an owner archives court 3
- **THEN** public reads of the venue no longer list court 3, availability no longer offers it, and the owner still sees it marked as archived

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

### Requirement: Strict validation

Request bodies SHALL be validated strictly: unknown fields, wrong types and out-of-range values SHALL return `400` with the failing field names. Money SHALL be non-negative integers in minor units. Durations and steps SHALL be whole minutes from 5 to 1440.

#### Scenario: Price as a decimal

- **WHEN** an owner creates a service with base price `420.50`
- **THEN** the response is `400` naming `basePrice`

### Requirement: Development seed

A seed command SHALL create three active venues for padel and tennis in at least two time zones, with resources, services, opening hours, at least one exception and peak pricing rules, owned by the seeded owner user. Running it again SHALL NOT create duplicates. It SHALL find the owner's id through Auth's public API, not Auth's database.

#### Scenario: Seed twice

- **WHEN** a developer runs the catalog seed twice
- **THEN** there are exactly three seeded venues, and each has free slots for the coming week

### Requirement: Websites that may embed a venue

An owner SHALL be able to replace the list of websites that may embed their venue with `PUT /venues/{id}/embed`: at most 20 distinct origins, empty for none, which is also the state of a new venue. An origin SHALL be `https://` followed by a host name and an optional port, or `http://localhost` with an optional port. Anything else, wildcards and paths included, SHALL get `400`. Someone else's venue SHALL get `404`.

#### Scenario: Replace the list

- **GIVEN** a venue that may be embedded on `https://old.example`
- **WHEN** its owner sends the list `https://club.example` and `http://localhost:8080`
- **THEN** the response is `200` with exactly those two origins

#### Scenario: Not an origin

- **WHEN** an owner sends `https://club.example/page`, `https://*.club.example`, `http://club.example` or `https://club.example;script-src`
- **THEN** the response is `400` and the list is unchanged

#### Scenario: Someone else's venue

- **WHEN** an owner sends a list for a venue of another owner
- **THEN** the response is `404`

### Requirement: Public read of the embedding list

`GET /venues/{id}/embed` SHALL return the list without authentication for a venue of any status, archived ones included, and SHALL return nothing else about the venue. An unknown venue SHALL get `404`.

#### Scenario: Suspended venue

- **GIVEN** a suspended venue that may be embedded on `https://club.example`
- **WHEN** anyone reads its embedding list
- **THEN** the response is `200` with only that origin, while `GET /venues/{id}` answers `404`
