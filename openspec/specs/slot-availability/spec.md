# slot-availability Specification

## Purpose

Tells clients which slots of a service they can book, on which resource, at what time and for what price, using the venue's own calendar and clock, and keeps that answer fresh as bookings come and go.

## Requirements

### Requirement: Availability endpoint

`GET /venues/{venueId}/availability` SHALL be public and take `serviceId`, `from` and `to` (local dates `YYYY-MM-DD` in the venue's time zone, inclusive) and an optional `resourceId`. The response SHALL contain the venue's time zone and currency, and the free slots ordered by start time and then resource, each with `resourceId`, `start`, `end` and `price`. `start` and `end` SHALL be ISO 8601 timestamps with the venue's UTC offset at that instant.

#### Scenario: Slots for one day

- **GIVEN** an active padel venue in `Europe/Lisbon` with a 90-minute service on two courts
- **WHEN** a client requests availability for that service from `2027-01-15` to `2027-01-15`
- **THEN** the response is `200` with currency and time zone, and every slot has a `start` like `2027-01-15T08:00:00+00:00`, an `end` 90 minutes later and an integer `price`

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

### Requirement: Slot grid

For each resource the service runs on and each date, slots SHALL start at the beginning of each opening interval and then every start step, and SHALL end one service duration later. A slot SHALL fit entirely inside one opening interval. Steps and durations SHALL be measured in elapsed minutes.

#### Scenario: 90-minute service on a 30-minute step

- **GIVEN** a court open `08:00–11:00` and a 90-minute service with a 30-minute step
- **WHEN** availability for that date is requested
- **THEN** the court's slots start at `08:00`, `08:30`, `09:00` and `09:30`, and none starts at `10:00`, because it would end after `11:00`

#### Scenario: Split opening hours

- **GIVEN** a court open `07:00–09:00` and `17:00–19:00` and a 60-minute service with a 60-minute step
- **THEN** the slots start at `07:00`, `08:00`, `17:00` and `18:00`

### Requirement: Opening intervals per date

The opening intervals of a date SHALL be the venue's regular hours, replaced by a venue exception for that date if any, and then by a resource exception for that date if any, unless the venue exception closes the venue.

#### Scenario: Venue closure

- **GIVEN** a venue-wide closure on 2027-01-01
- **THEN** availability for 2027-01-01 has no slots

#### Scenario: Special hours for one court

- **GIVEN** a venue open `08:00–22:00` and an exception for court 2 on that date with hours `12:00–14:00`
- **THEN** court 2's slots lie inside `12:00–14:00`, and the other courts keep `08:00–22:00`

### Requirement: No past slots

Slots that start at or before the current time SHALL be left out.

#### Scenario: Today

- **GIVEN** the current venue time is `10:15`
- **WHEN** availability for today is requested
- **THEN** no slot starts at or before `10:15`

### Requirement: Time zones and DST

All calendar calculation SHALL use the venue's time zone. On a day when clocks move, slots SHALL still be generated in elapsed time from the start of each opening interval. Each timestamp SHALL carry the offset in force at that instant, so no local time is skipped or doubled by mistake.

#### Scenario: Spring forward

- **GIVEN** a venue in `Europe/Warsaw` open `00:00–24:00` with a 60-minute service and a 60-minute step
- **WHEN** availability for `2027-03-28` is requested, the day clocks jump from 02:00 to 03:00
- **THEN** there are 23 slots per resource, the slot after `01:00+01:00` starts at `03:00+02:00`, and no slot starts at a local time between `02:00` and `03:00`

#### Scenario: Fall back

- **GIVEN** the same venue
- **WHEN** availability for `2027-10-31` is requested, the day clocks go back from 03:00 to 02:00
- **THEN** there are 25 slots per resource, and two of them start at local `02:00`, one at `+02:00` and one at `+01:00`

### Requirement: Busy time

A slot SHALL NOT be offered when it overlaps, as a half-open interval, a busy interval of the same resource. A booking SHALL count as busy while it is confirmed, and while it is held and its hold has not expired. Cancelled and expired bookings SHALL NOT count. A slot that ends exactly when a booking starts, or starts exactly when one ends, SHALL still be offered.

#### Scenario: Confirmed booking

- **GIVEN** a confirmed booking on court 1 from `18:00` to `19:30`
- **THEN** court 1 offers no slot overlapping `18:00–19:30`, still offers the slot `16:30–18:00` and the slot `19:30–21:00`, and court 2 is unaffected

#### Scenario: Hold expires without an event

- **GIVEN** a held booking on court 1 for `10:00–11:30` whose hold expired one minute ago, and no `booking.expired` event has arrived
- **THEN** the slot `10:00–11:30` on court 1 is offered again

### Requirement: Busy-time projection from booking events

Catalog SHALL keep its own record of busy intervals, built only from `booking.held`, `booking.confirmed`, `booking.cancelled` and `booking.expired` events. Cancelled and expired SHALL be final for a booking: a later held or confirmed event for the same booking SHALL be ignored, and a held event arriving after confirmed SHALL NOT downgrade it. Processing the same event twice SHALL have the same effect as processing it once.

#### Scenario: Out-of-order events

- **WHEN** `booking.cancelled` for booking B arrives before `booking.held` for B
- **THEN** B never counts as busy

#### Scenario: Confirmation after hold

- **WHEN** `booking.held` and then `booking.confirmed` arrive for booking B
- **THEN** B counts as busy after its hold expiry time

### Requirement: Slot price

Each slot's price SHALL be computed minute by minute. Each minute SHALL cost the price that applies at that minute's local time, divided by the service duration. That price SHALL be the price of the service's pricing rule covering that weekday and time, or the base price outside every rule. The sum SHALL be rounded once, half up, to a whole minor unit. A rule window SHALL include its start time and exclude its end time.

#### Scenario: Slot entirely off-peak

- **GIVEN** a 90-minute service with base price 42000 and a rule of 60000 on weekdays `18:00–22:00`
- **THEN** the weekday slot `16:00–17:30` costs 42000

#### Scenario: Slot crossing into peak

- **GIVEN** the same service
- **THEN** the weekday slot `17:30–19:00` costs 54000 (30 minutes at base, 60 minutes at peak)

#### Scenario: Slot starting at the rule boundary

- **GIVEN** the same service
- **THEN** the weekday slot `18:00–19:30` costs 60000, and the slot `20:30–22:00` costs 60000

#### Scenario: Slot crossing out of peak

- **GIVEN** the same service
- **THEN** the weekday slot `21:00–22:30` costs 54000 (60 minutes at peak, 30 minutes at base)

#### Scenario: Weekend without the rule

- **GIVEN** the same service
- **THEN** the Saturday slot `18:00–19:30` costs 42000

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
