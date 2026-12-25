## MODIFIED Requirements

### Requirement: Pages by role

The navigation SHALL show "Venues" and "Statistics" to all staff, and "Users" and "Staff" only to a superadmin and an admin. A moderator who opens `/users` or `/staff` SHALL get status `403` with a message that their role cannot open the page and a link to the moderation queue. They SHALL stay signed in.

#### Scenario: Moderator opens Users

- **WHEN** a moderator opens `/users`
- **THEN** the status is `403`, the page says their role can't open it and links to `/venues`

#### Scenario: Moderator opens Statistics

- **WHEN** a moderator follows "Statistics" in the navigation
- **THEN** `/stats` opens with the platform statistics

## ADDED Requirements

### Requirement: Platform statistics page

`/stats` SHALL show accounts, venues by status, bookings by status, and paid and refunded amounts per currency. It SHALL offer the last 7, 30 and 90 days as links that keep the choice in the address, mark the current one, and use 30 days for a missing or unknown value. It SHALL say which numbers are for the period and which are current. The page SHALL pass an automated WCAG 2.1 AA check.

#### Scenario: Change the period

- **GIVEN** an admin on `/stats`
- **WHEN** they choose the last 7 days
- **THEN** the address is `/stats?days=7`, that choice is marked as current and the numbers are for 7 days

#### Scenario: A part is missing

- **GIVEN** the gateway answers with `payments` `null`
- **WHEN** an admin opens `/stats`
- **THEN** the payments section says its numbers are unavailable right now, and the other sections show theirs

#### Scenario: Nothing was paid

- **GIVEN** no payment in the period
- **WHEN** an admin opens `/stats`
- **THEN** the payments section says there were no payments in this period
