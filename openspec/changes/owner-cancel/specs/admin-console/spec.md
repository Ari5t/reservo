# Spec Delta

## ADDED Requirements

### Requirement: Venue bookings for admins

`/venues/[venueId]/bookings` SHALL list a venue's upcoming bookings by start time, in the venue's time zone, with date, time, service, court, price, status and, for a cancelled one, who cancelled it and why. A next page SHALL be reachable while there is one. The venue's page SHALL link to it for a superadmin and an admin only. A moderator who opens it SHALL get status `403` as on other pages closed to their role.

#### Scenario: Admin opens the bookings of a suspended venue

- **GIVEN** a suspended venue in `Europe/Lisbon` with a confirmed booking tomorrow at 18:00 local time
- **WHEN** an admin follows "Bookings" on the venue's page
- **THEN** the booking is listed at 18:00 with the badge "Confirmed"

#### Scenario: Nothing upcoming

- **GIVEN** a venue with no upcoming booking
- **WHEN** an admin opens its bookings
- **THEN** the page says so and does not offer "Cancel all"

#### Scenario: Moderator

- **WHEN** a moderator opens a venue, then its bookings address
- **THEN** the venue's page has no link to the bookings, and the address answers `403`

### Requirement: Cancel one booking

Each upcoming `held` or `confirmed` booking SHALL offer "Cancel", with a dialog that asks for a reason and says that the client will see it and get a full refund. After confirming, the row SHALL show the new status and the reason. An empty reason SHALL keep the dialog open with an error and send nothing. When the booking can no longer be cancelled, the page SHALL say so.

#### Scenario: Cancel with a reason

- **WHEN** an admin cancels a confirmed booking with the reason "Venue closed"
- **THEN** the gateway receives that reason, and the row shows "Cancelled" and "Venue closed"

#### Scenario: Empty reason

- **WHEN** an admin confirms with an empty reason
- **THEN** the dialog stays open with an error next to the reason, and no request is sent

#### Scenario: Started meanwhile

- **GIVEN** the gateway answers `409`
- **WHEN** an admin confirms
- **THEN** the page says that the booking can no longer be cancelled

### Requirement: Cancel all future bookings

The bookings page SHALL offer "Cancel all" while the venue has upcoming bookings. The dialog SHALL name the venue, ask for one reason, say that every client is refunded in full and that this cannot be undone, and, for an active venue, warn that it keeps taking bookings until it is suspended. Afterwards the page SHALL say how many bookings were cancelled.

#### Scenario: Cancel all

- **GIVEN** a suspended venue with 3 upcoming confirmed bookings
- **WHEN** an admin confirms "Cancel all" with the reason "Venue closed"
- **THEN** the page says that 3 bookings were cancelled, and every row shows "Cancelled"

#### Scenario: Active venue

- **WHEN** an admin opens the dialog for an active venue
- **THEN** it warns that the venue still takes new bookings

#### Scenario: Gateway timed out

- **GIVEN** the gateway answers `504`
- **WHEN** an admin confirms
- **THEN** the dialog stays open with the typed reason, and says that some bookings may already be cancelled and that trying again is safe
