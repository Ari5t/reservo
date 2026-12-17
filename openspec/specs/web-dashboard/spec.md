# web-dashboard Specification

## Purpose

Gives venue owners their pages in the Reservo web app: their venues and a read-only list of each venue's bookings, kept apart from client pages.

## Requirements

### Requirement: Owner-only pages

`/dashboard` and every page under it SHALL require a signed-in owner. A signed-out visitor SHALL be sent to `/login` with the requested path in `next`. A signed-in client SHALL see a page that says the dashboard is for venue owners, with status `403`. The header SHALL show a "Dashboard" link only to owners.

#### Scenario: Client opens the dashboard

- **GIVEN** a signed-in client
- **WHEN** they open `/dashboard`
- **THEN** the status is `403` and the page says the dashboard is for venue owners

#### Scenario: Signed-out visitor

- **WHEN** a signed-out visitor opens `/dashboard`
- **THEN** they are redirected to `/login?next=/dashboard`

### Requirement: Owner's venues

`/dashboard` SHALL list the owner's venues with name, category and whether the venue is archived. Each venue SHALL link to its bookings page.

#### Scenario: Two venues

- **GIVEN** an owner with venues "Padel Club Lisboa" and "Tennis Porto"
- **WHEN** they open `/dashboard`
- **THEN** both are listed, each linking to `/dashboard/venues/<id>`

### Requirement: Venue bookings list

`/dashboard/venues/[venueId]` SHALL list the venue's bookings from a chosen date, today by default, in the venue's time zone. Each row SHALL show date and time, service, court, price and a status badge. "Load more" SHALL fetch the next page. The page SHALL be read-only. A venue the owner does not own SHALL show the not-found page with status `404`.

#### Scenario: Bookings in venue time

- **GIVEN** a venue in `Europe/Lisbon` with a confirmed booking from `2027-01-15T18:00:00Z` to `19:00:00Z` on "Court 1" for "Padel 60 min"
- **WHEN** the owner opens its bookings page with the date 2027-01-15
- **THEN** a row shows `18:00–19:00`, "Padel 60 min", "Court 1", the price and the badge "Confirmed"

#### Scenario: No bookings

- **GIVEN** no bookings from the chosen date
- **WHEN** the page renders
- **THEN** it says there are no bookings from that date

#### Scenario: Someone else's venue

- **GIVEN** the gateway answers the bookings request with `404`
- **WHEN** the owner opens `/dashboard/venues/<id>`
- **THEN** the status is `404` and the not-found page is shown

### Requirement: Accessible dashboard

Every dashboard page SHALL pass an automated WCAG 2.1 AA check and SHALL work by keyboard alone.

#### Scenario: Axe on the bookings page

- **WHEN** the accessibility check runs on `/dashboard/venues/<id>` with bookings listed
- **THEN** it reports no violations
