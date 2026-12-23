# Spec Delta

## ADDED Requirements

### Requirement: Change password

`POST /auth/change-password` with an email, the current password and a new password SHALL replace the password, revoke every earlier refresh token of the account and return `200` with a new token pair. It SHALL need no access token. Wrong credentials SHALL return the same `401` as a login. A blocked or deactivated account SHALL get `403` with type `account-blocked`. A new password equal to the current one SHALL return `400` naming `newPassword`.

#### Scenario: Password is changed

- **GIVEN** a client signed in on another device
- **WHEN** they change their password with the correct current one
- **THEN** the response is `200` with a token pair, the old password returns `401` on login, and the other device's refresh token returns `401`

#### Scenario: Wrong current password

- **WHEN** the current password is wrong
- **THEN** the response is `401` with the same body as a failed login, and the password is unchanged

#### Scenario: Same password again

- **WHEN** a moderator sends the temporary password as the new one
- **THEN** the response is `400` naming `newPassword`, and the change is still required

## MODIFIED Requirements

### Requirement: Registration

`POST /auth/register` with an email, a password and an optional `accountType` (`client` or `owner`, default `client`) SHALL create a user with that role and return `201` with the user's id, email, role and creation time. Emails SHALL be trimmed and compared case-insensitively. The response SHALL NOT include tokens or the password hash.

#### Scenario: New user registers

- **WHEN** a client posts `{"email": "Ann@Example.com ", "password": "<valid password>"}`
- **THEN** the response is `201` with `email` `ann@example.com` and `role` `client`

#### Scenario: New owner registers

- **WHEN** a person registers with `"accountType": "owner"`
- **THEN** the response is `201` with `role` `owner`, and they can log in at once

#### Scenario: Email already taken

- **GIVEN** a user with email `ann@example.com` exists
- **WHEN** a client registers with `ANN@example.com`
- **THEN** the response is `409` and no user or event is created

#### Scenario: Role cannot be chosen at sign-up

- **WHEN** a client registers with `"role": "operator"` in the body
- **THEN** the response is `400` naming the unknown `role` field, and no user is created

#### Scenario: Staff account type

- **WHEN** a person registers with `"accountType": "admin"`
- **THEN** the response is `400` naming `accountType`, and no user is created

### Requirement: Development seed

A seed command SHALL create one user for each of the roles `client`, `owner`, `operator` and `superadmin`, with fixed emails and passwords taken from env. Running it again SHALL NOT create duplicates or fail. The seeded superadmin SHALL be able to log in without changing the password first.

#### Scenario: Seed is idempotent

- **WHEN** the seed runs twice against the same database
- **THEN** exactly four seed users exist, one per seeded role, and each can log in with its env password
