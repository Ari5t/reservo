# user-blocking Specification

## Purpose

Lets platform staff find client and owner accounts and stop an abusive one from using Reservo, and tells other services when that happens.

## Requirements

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

### Requirement: Block a user

`POST /admin/users/{id}/block` by a superadmin or an admin SHALL block a non-staff account, revoke all its refresh tokens and record one `user.blocked` event, all in one transaction, and return the account. Blocking a blocked account SHALL return it unchanged without a second event. An unknown id or a staff account SHALL return `404`.

#### Scenario: Owner is blocked

- **GIVEN** an owner signed in on two devices
- **WHEN** an admin blocks them
- **THEN** the response is `200` with `blockedAt`, both refresh tokens return `401`, and one `user.blocked` event with their id is recorded

#### Scenario: Blocked twice

- **WHEN** an admin blocks the same user twice, one after the other or at the same time
- **THEN** both responses are `200` with the same `blockedAt`, and exactly one event is recorded

#### Scenario: Staff account

- **WHEN** an admin blocks the id of a moderator
- **THEN** the response is `404` and the moderator can still sign in

### Requirement: Blocked users cannot get a session

While an account is blocked, logging in with the correct password SHALL return `403` with problem type `account-blocked` and no tokens, and refreshing SHALL return `401`. A wrong password SHALL still return the same `401` as an unknown email. An access token issued before the block MAY work until it expires.

#### Scenario: Login while blocked

- **GIVEN** a blocked client
- **WHEN** they log in with the correct password
- **THEN** the response is `403` with type `account-blocked`

#### Scenario: Wrong password while blocked

- **GIVEN** a blocked client
- **WHEN** someone logs in to the account with a wrong password
- **THEN** the response is the same `401` as for an unknown email

#### Scenario: Login that races with the block

- **GIVEN** a login that read the account just before it was blocked and got a token pair
- **WHEN** that refresh token is used after the block
- **THEN** the response is `401`

### Requirement: Unblock a user

`POST /admin/users/{id}/unblock` by a superadmin or an admin SHALL lift the block, record one `user.unblocked` event in the same transaction and return the account. Sessions revoked by the block SHALL stay revoked. Unblocking an account that is not blocked SHALL return it unchanged without an event.

#### Scenario: User signs in again

- **GIVEN** a blocked client
- **WHEN** an admin unblocks them
- **THEN** a login with the correct password returns `200`, and a refresh token from before the block still returns `401`

#### Scenario: Not blocked

- **WHEN** an admin unblocks a user who is not blocked
- **THEN** the response is `200` with `blockedAt` `null` and no event is recorded
