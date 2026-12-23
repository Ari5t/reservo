# venue-moderation Specification

## Purpose

Keeps venues that platform staff have not approved, or have taken down, away from clients, and lets owners see why and try again.

## Requirements

### Requirement: Venue status

A venue SHALL have one status: `pending`, `active`, `rejected` or `suspended`. A venue created by an owner SHALL be `pending`. A `rejected` or `suspended` venue SHALL have a reason; the other statuses SHALL have none. Venues that existed before moderation was introduced SHALL be `active`.

#### Scenario: New venue

- **WHEN** an owner creates a venue
- **THEN** the response has `status` `pending` and `statusReason` `null`, and `GET /venues/{id}` returns `404`

#### Scenario: Existing venues

- **GIVEN** a database with venues created before this change
- **WHEN** the migration runs
- **THEN** those venues are `active` and still publicly listed, and a venue created afterwards is `pending`

### Requirement: Approve and reject

`POST /admin/venues/{id}/approve` SHALL make a `pending` venue `active`. `POST /admin/venues/{id}/reject` with a `reason` SHALL make a `pending` venue `rejected`. Both SHALL be open to a superadmin, an admin and a moderator, and SHALL return the venue.

#### Scenario: Approved venue becomes public

- **GIVEN** a pending venue
- **WHEN** a moderator approves it
- **THEN** the response is `200` with `status` `active`, and the venue appears in `GET /venues`

#### Scenario: Rejected with a reason

- **GIVEN** a pending venue
- **WHEN** a moderator rejects it with the reason "The address is missing"
- **THEN** its owner reads `status` `rejected` and that `statusReason`, and the venue is not public

#### Scenario: Two moderators at once

- **GIVEN** a pending venue
- **WHEN** one moderator approves it and another rejects it at the same time
- **THEN** one gets `200`, the other gets `409`, and the venue has the status of the first

### Requirement: Suspend and restore

`POST /admin/venues/{id}/suspend` with a `reason` SHALL make an `active` venue `suspended`. `POST /admin/venues/{id}/restore` SHALL make a `suspended` venue `active` and clear the reason. Only a superadmin or an admin SHALL be able to call them.

#### Scenario: Suspended venue

- **GIVEN** an active venue
- **WHEN** an admin suspends it with a reason
- **THEN** it leaves `GET /venues`, its availability returns `404`, and its owner sees the status and the reason

#### Scenario: Restored venue

- **GIVEN** a suspended venue
- **WHEN** an admin restores it
- **THEN** it is public again and `statusReason` is `null`

#### Scenario: Moderator cannot suspend

- **WHEN** a moderator calls suspend or restore
- **THEN** the response is `403` and the venue is unchanged

### Requirement: Invalid moderation requests

A decision that does not fit the venue's current status SHALL return `409`. An unknown, malformed or archived venue id SHALL return `404`. A `reason` SHALL be 1 to 500 characters after trimming; otherwise the response SHALL be `400` naming `reason`. None of these SHALL change the venue or record an event.

#### Scenario: Approve a rejected venue

- **GIVEN** a rejected venue
- **WHEN** a moderator approves it
- **THEN** the response is `409` and the venue stays rejected

#### Scenario: Blank reason

- **WHEN** a moderator rejects a pending venue with the reason `"   "`
- **THEN** the response is `400` naming `reason` and the venue stays pending

#### Scenario: Archived venue

- **GIVEN** a pending venue that its owner has archived
- **WHEN** a moderator approves it
- **THEN** the response is `404`

### Requirement: Staff venue list

`GET /admin/venues` SHALL return venues that are not archived, oldest first, with their summary, owner id, status, reason and creation time, in pages with `limit` (1 to 50, default 20) and an opaque `cursor`. It SHALL accept a `status` filter. A superadmin, an admin and a moderator SHALL be able to call it.

#### Scenario: Moderation queue

- **GIVEN** two pending venues and one active venue
- **WHEN** a moderator calls `GET /admin/venues?status=pending`
- **THEN** only the two pending venues are returned, the older one first

#### Scenario: Next page

- **GIVEN** 3 venues
- **WHEN** an admin lists them with `limit=2` and then follows `nextCursor`
- **THEN** each venue appears exactly once and the second page has `nextCursor` `null`

#### Scenario: Owner

- **WHEN** an owner calls `GET /admin/venues`
- **THEN** the response is `403`

### Requirement: Staff venue read

`GET /admin/venues/{id}` SHALL return a venue of any status that is not archived, with its resources, services, opening hours, exceptions, pricing rules, status, reason and owner id. A superadmin, an admin and a moderator SHALL be able to call it.

#### Scenario: Review a pending venue

- **GIVEN** a pending venue with one court and one service
- **WHEN** a moderator reads it
- **THEN** the response is `200` with the court, the service and the owner id

### Requirement: Owner resubmits a rejected venue

An owner SHALL be able to change a venue in any status, and a change SHALL NOT alter the status. `POST /venues/{id}/resubmit` by its owner SHALL make a `rejected` venue `pending` and clear the reason. In any other status it SHALL return `409`. Someone else's venue SHALL return `404`.

#### Scenario: Fix and resubmit

- **GIVEN** a rejected venue
- **WHEN** its owner updates the name and resubmits it
- **THEN** the venue is `pending` with no reason and appears in the moderation queue

#### Scenario: Suspended venue

- **GIVEN** a suspended venue
- **WHEN** its owner resubmits it
- **THEN** the response is `409` and it stays suspended

### Requirement: Blocked owner's venues

When Catalog processes `user.blocked`, it SHALL suspend that user's `active` venues and reject their `pending` venues, both with the reason `owner_blocked`. Venues already rejected or suspended SHALL keep their status and reason. Processing the event twice SHALL have the effect of processing it once. `user.unblocked` SHALL NOT change any venue.

#### Scenario: Owner with several venues

- **GIVEN** an owner with an active, a pending and a suspended venue, the last with the reason "Fake photos"
- **WHEN** `user.blocked` for the owner is processed
- **THEN** the first is suspended and the second rejected, both with the reason `owner_blocked`, the third is unchanged, and other owners' venues are unchanged

#### Scenario: Approval that races with the block

- **GIVEN** a pending venue
- **WHEN** a moderator approves it while `user.blocked` for its owner is being processed
- **THEN** the venue does not end up active

#### Scenario: Redelivered after a restore

- **GIVEN** a venue suspended by a block and then restored by an admin
- **WHEN** the same `user.blocked` event is delivered again
- **THEN** the venue stays active

### Requirement: Existing bookings survive a status change

A status change SHALL NOT cancel or change bookings. New holds SHALL be refused while the venue is not active, and its owner SHALL still be able to list its bookings.

#### Scenario: Hold at a suspended venue

- **GIVEN** a suspended venue with a confirmed booking
- **WHEN** a client tries to hold another slot there
- **THEN** the response is `422`, and the existing booking is still confirmed
