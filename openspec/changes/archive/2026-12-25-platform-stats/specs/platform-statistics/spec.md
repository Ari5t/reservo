# platform-statistics Specification

## Purpose

Counts and sums that tell platform staff how Reservo is doing and tell an owner how their venues are doing. Each service answers from its own database for a recent period.

## ADDED Requirements

### Requirement: Statistics period

Every statistics endpoint SHALL accept `days` with the value `7`, `30` or `90`, and use `30` without it. The period SHALL be the last `days` times 24 hours up to now. Any other value and any unknown parameter SHALL get `400`.

#### Scenario: Default period

- **GIVEN** one booking made 29 days ago and one made 31 days ago
- **WHEN** staff read the statistics without `days`
- **THEN** only the first booking is counted

#### Scenario: Unsupported period

- **WHEN** staff read the statistics with `days=365`
- **THEN** the response is `400` naming `days`

### Requirement: Account statistics

`GET /admin/stats` of Auth SHALL return the current number of client accounts, of owner accounts and of blocked accounts among them, and the number of client and owner accounts registered in the period. Staff accounts SHALL NOT be counted. A superadmin, an admin and a moderator SHALL be able to call it, judged by their stored account.

#### Scenario: Accounts are counted

- **GIVEN** 3 clients, one of them blocked, 2 owners, and 1 moderator, with one client registered 40 days ago and the rest today
- **WHEN** a moderator reads the statistics for 30 days
- **THEN** the answer has 3 clients, 2 owners, 1 blocked and 4 registered

#### Scenario: Deactivated moderator

- **GIVEN** a moderator who was deactivated and still holds an unexpired access token
- **WHEN** they read the statistics
- **THEN** the response is `403`

### Requirement: Venue statistics

`GET /admin/stats` of Catalog SHALL return the current number of venues in each moderation status, zero included. Archived venues SHALL NOT be counted. The period SHALL NOT affect these numbers.

#### Scenario: Venues by status

- **GIVEN** 2 active venues, 1 pending venue and 1 archived venue
- **WHEN** staff read the statistics
- **THEN** the answer has 2 active, 1 pending, 0 rejected and 0 suspended

### Requirement: Booking statistics

`GET /admin/stats` of Booking SHALL return, for the bookings made in the period, how many are in each status now, zero included.

#### Scenario: Bookings by status

- **GIVEN** 2 confirmed, 1 cancelled and 1 expired booking made today
- **WHEN** staff read the statistics
- **THEN** the answer has 2 confirmed, 1 cancelled, 1 expired and 0 held

### Requirement: Payment statistics

`GET /admin/stats` of Payments SHALL return, for the payments created in the period, one entry per currency with the total amount paid, refunded payments included, and the total amount refunded, both in minor units. Payments that were never charged SHALL NOT be counted. Amounts in different currencies SHALL NOT be added together.

#### Scenario: Paid and refunded

- **GIVEN** in EUR a succeeded payment of 5000 and a refunded one of 3000, in UAH a succeeded payment of 80000, and a cancelled payment, all created today
- **WHEN** staff read the statistics
- **THEN** the answer has EUR with 8000 paid and 3000 refunded, and UAH with 80000 paid and 0 refunded

#### Scenario: No payments

- **WHEN** no payment was charged in the period
- **THEN** the list of currencies is empty

### Requirement: Staff only

`GET /admin/stats` of every service SHALL answer `403` to a caller who is not a superadmin, an admin or a moderator, and `401` without a valid token.

#### Scenario: Owner asks for platform statistics

- **WHEN** an owner calls `GET /admin/stats` of any of the four services
- **THEN** the response is `403`

### Requirement: Owner statistics

`GET /owner/stats` of Booking SHALL return every venue of the calling owner, archived ones included, with its id and name and, for its bookings made in the period, the number confirmed, the number cancelled and the revenue per currency in minor units. Revenue SHALL be the total price of the confirmed bookings, which is what clients paid and did not get back.

#### Scenario: Own venues only

- **GIVEN** owner O has venue V with a confirmed booking of 5000 EUR, a confirmed one of 3000 EUR and a cancelled one of 4000 EUR, and owner P has a venue with bookings
- **WHEN** O reads the statistics
- **THEN** the answer has only V, with 2 confirmed, 1 cancelled and a revenue of 8000 EUR

#### Scenario: Venue without bookings

- **GIVEN** an owner with a venue nobody has booked in the period
- **WHEN** they read the statistics
- **THEN** the venue is returned with zero counts and no revenue entries

### Requirement: Access to owner statistics

Only the role `owner` SHALL be able to call `GET /owner/stats`. Booking SHALL learn the owner's venues from Catalog with the caller's token; when Catalog cannot say, the answer SHALL be `503`.

#### Scenario: Catalog down

- **GIVEN** Catalog does not answer
- **WHEN** an owner reads the statistics
- **THEN** the response is `503`

#### Scenario: Other roles

- **WHEN** a client or an admin calls `GET /owner/stats`
- **THEN** the response is `403`
