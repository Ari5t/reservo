# Spec Delta

## ADDED Requirements

### Requirement: Venue bookings for the owner

An owner SHALL be able to list the bookings of a venue they own, in every status. The list SHALL hold bookings that start at or after `from`, or after the request time when `from` is absent. It SHALL be ordered by start time, then id, paged by an opaque cursor. Other roles SHALL get `403`.

#### Scenario: Upcoming bookings in order

- **GIVEN** owner O owns venue V with bookings starting at 18:00 (confirmed) and 10:00 (held) tomorrow, and one that started yesterday
- **WHEN** O requests V's bookings without `from`
- **THEN** the response lists the 10:00 and then the 18:00 booking, with their statuses, and not yesterday's

#### Scenario: Next page

- **GIVEN** V has 3 bookings after `from`
- **WHEN** O requests them with `limit=2`, then with the returned cursor
- **THEN** the first page holds the 2 earliest and a cursor, and the second page holds the third and a null cursor

#### Scenario: Client token

- **WHEN** a client requests V's bookings
- **THEN** the response is `403`

### Requirement: Venue ownership is checked with Catalog

Booking SHALL ask Catalog whether the caller owns the venue, using the caller's token, before listing. A venue that is unknown or owned by someone else SHALL answer `404`. When Catalog is unreachable or fails, the answer SHALL be `503`, and no bookings SHALL be returned.

#### Scenario: Someone else's venue

- **GIVEN** venue V is owned by owner P
- **WHEN** owner O requests V's bookings
- **THEN** the response is `404`

#### Scenario: Catalog down

- **GIVEN** Catalog does not answer
- **WHEN** owner O requests V's bookings
- **THEN** the response is `503`
