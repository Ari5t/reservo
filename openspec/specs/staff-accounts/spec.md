# staff-accounts Specification

## Purpose

Gives the platform its own staff (superadmin, admins and moderators), and controls who can create and deactivate them and how they first sign in.

## Requirements

### Requirement: Single superadmin

At most one user SHALL have the role `superadmin`, enforced by the database. Only the seed SHALL create it. No API SHALL create, change or deactivate it.

#### Scenario: Second superadmin is refused

- **GIVEN** a superadmin exists
- **WHEN** a second user row with role `superadmin` is inserted
- **THEN** the database rejects it

#### Scenario: Superadmin through the API

- **WHEN** the superadmin posts `{"email": "x@example.com", "password": "<valid>", "role": "superadmin"}` to `/admin/staff`
- **THEN** the response is `400` naming `role`, and no user is created

### Requirement: Create staff

`POST /admin/staff` with an email, a temporary password and a role SHALL create a staff account and return `201` with its id, email, role, creation time and `deactivatedAt` `null`. A superadmin SHALL be able to create an `admin` or a `moderator`; an admin only a `moderator`. A taken email SHALL return `409`. Staff accounts SHALL NOT publish `user.registered`.

#### Scenario: Superadmin creates an admin

- **WHEN** the superadmin posts a new email, a valid password and role `admin`
- **THEN** the response is `201` with role `admin` and without the password

#### Scenario: Admin creates a moderator

- **WHEN** an admin posts a new email, a valid password and role `moderator`
- **THEN** the response is `201` with role `moderator`

#### Scenario: Admin tries to create an admin

- **WHEN** an admin posts role `admin`
- **THEN** the response is `403` and no user is created

#### Scenario: Moderator tries to create staff

- **WHEN** a moderator calls `POST /admin/staff`
- **THEN** the response is `403`

#### Scenario: Staff email stays in Auth

- **WHEN** a staff account is created
- **THEN** no event is recorded for it

### Requirement: Temporary password

A staff account created through the API SHALL have to change its password before its first session. Until then, logging in with the correct password SHALL return `403` with problem type `password-change-required` and no tokens.

#### Scenario: First sign-in

- **GIVEN** a moderator who was just created
- **WHEN** they log in with the temporary password
- **THEN** the response is `403` with type `password-change-required` and contains no token

#### Scenario: Wrong temporary password

- **GIVEN** the same moderator
- **WHEN** they log in with a wrong password
- **THEN** the response is the same `401` as for an unknown email

#### Scenario: After the change

- **GIVEN** the moderator changed the password with `POST /auth/change-password`
- **WHEN** they log in with the new password
- **THEN** the response is `200` with a token pair whose role is `moderator`

### Requirement: List staff

`GET /admin/staff` SHALL return every staff account, the superadmin and deactivated ones included, oldest first, with id, email, role, creation time and `deactivatedAt`. Only a superadmin or an admin SHALL be able to call it.

#### Scenario: Admin lists staff

- **GIVEN** a superadmin, an admin and a deactivated moderator
- **WHEN** the admin calls `GET /admin/staff`
- **THEN** all three are returned, and only the moderator has a `deactivatedAt`

### Requirement: Deactivate staff

`POST /admin/staff/{id}/deactivate` SHALL deactivate a staff account, revoke all its refresh tokens and return the account. A superadmin SHALL be able to deactivate an admin or a moderator; an admin only a moderator. Repeating it SHALL return the account unchanged. An id that is not a staff account SHALL return `404`.

#### Scenario: Deactivated moderator

- **GIVEN** a signed-in moderator
- **WHEN** an admin deactivates them
- **THEN** their refresh token returns `401`, and a login with the correct password returns `403` with type `account-blocked`

#### Scenario: Admin deactivates an admin

- **WHEN** an admin deactivates another admin
- **THEN** the response is `403` and the target can still sign in

#### Scenario: Superadmin cannot be deactivated

- **WHEN** the superadmin's own id is deactivated
- **THEN** the response is `403`

#### Scenario: Client id

- **WHEN** the superadmin deactivates the id of a client
- **THEN** the response is `404` and the client is unchanged

### Requirement: Staff actions check the current account

Every `/admin/*` endpoint of Auth SHALL check the caller's stored account, not only the access token: a deactivated caller, or one whose stored role is not allowed, SHALL get `403`.

#### Scenario: Deactivated admin with a live access token

- **GIVEN** an admin who was deactivated a minute ago and still holds an unexpired access token
- **WHEN** they call `POST /admin/staff`
- **THEN** the response is `403` and no account is created
