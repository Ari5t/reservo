# Spec Delta

## ADDED Requirements

### Requirement: Staff routes

The gateway SHALL forward the staff routes `/admin/staff`, `/admin/staff/{id}/deactivate`, `/admin/users`, `/admin/users/{id}/block` and `/admin/users/{id}/unblock` to Auth for the roles `superadmin` and `admin` only.

#### Scenario: Admin blocks a user

- **GIVEN** a signed-in admin
- **WHEN** they call `POST /admin/users/{id}/block` on the gateway
- **THEN** the response is Auth's `200` with the blocked account

#### Scenario: Other roles

- **WHEN** a signed-in client, owner, operator or moderator calls `GET /admin/users`
- **THEN** the response is `403` and Auth receives no request

## MODIFIED Requirements

### Requirement: Token responses are never stored

Routes whose responses carry credentials (`/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/change-password`) SHALL NOT support idempotency: the `Idempotency-Key` header SHALL be ignored on them and their responses SHALL NOT be written to Redis. If Redis is unreachable on a route that supports idempotency and the request has a key, the gateway SHALL return `503` rather than risk a duplicate.

#### Scenario: Login with a key

- **WHEN** a client logs in twice with the same `Idempotency-Key`
- **THEN** both requests reach Auth, each returns its own token pair, and Redis holds no token
