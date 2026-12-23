# Spec Delta

## MODIFIED Requirements

### Requirement: List users

`GET /admin/users` SHALL return non-staff accounts, newest first, with id, email, role, creation time and `blockedAt`, in pages with `limit` (1 to 50, default 20) and an opaque `cursor`. It SHALL accept a `role` filter, an `email` filter that matches any part of the address, ignoring case, and an `id` filter that matches one account exactly. A malformed `id` SHALL return `400`. Only a superadmin or an admin SHALL be able to call it.

#### Scenario: Search by part of an email

- **GIVEN** users `ann@example.com` and `bob@example.com`
- **WHEN** an admin calls `GET /admin/users?email=ANN`
- **THEN** only `ann@example.com` is returned

#### Scenario: Wildcards are plain text

- **GIVEN** a user `ann@example.com`
- **WHEN** an admin calls `GET /admin/users?email=%25`
- **THEN** no user is returned

#### Scenario: Next page

- **GIVEN** 3 users
- **WHEN** an admin lists them with `limit=2` and then follows `nextCursor`
- **THEN** each user appears exactly once and the second page has `nextCursor` `null`

#### Scenario: Staff are not listed

- **WHEN** an admin lists users
- **THEN** no superadmin, admin or moderator is in the result

#### Scenario: Moderator

- **WHEN** a moderator calls `GET /admin/users`
- **THEN** the response is `403`

#### Scenario: Owner of a venue

- **GIVEN** an owner and two other users
- **WHEN** an admin calls `GET /admin/users?id=<the owner's id>`
- **THEN** only the owner is returned

#### Scenario: Id of a staff account

- **WHEN** an admin calls `GET /admin/users?id=<a moderator's id>`
- **THEN** the response is `200` with no items

#### Scenario: Malformed id

- **WHEN** an admin calls `GET /admin/users?id=abc`
- **THEN** the response is `400`
