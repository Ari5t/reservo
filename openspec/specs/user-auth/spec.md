# user-auth Specification

## Purpose

Lets people create an account, sign in and stay signed in with a role (client, owner, operator or platform staff) that other services trust for authorization.

## Requirements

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

### Requirement: Input validation

Request bodies SHALL be validated before any processing. An invalid email, a password shorter than 10 or longer than 128 characters, or an unknown field SHALL be rejected with `400` and field-level messages.

#### Scenario: Short password

- **WHEN** a client registers with a 6-character password
- **THEN** the response is `400` and names the `password` field

### Requirement: Credential storage

Passwords SHALL be stored only as argon2id hashes. Refresh tokens SHALL be stored only as a one-way hash of the token. Neither a password nor a token SHALL be recoverable from the database.

#### Scenario: Database holds no plaintext

- **WHEN** a user registers and logs in
- **THEN** no column in the `auth` database contains the password or the refresh token in plain text

### Requirement: Login

`POST /auth/login` with valid credentials SHALL return `200` with an access token, a refresh token and the access token lifetime in seconds. Invalid credentials SHALL return `401` with the same body whether the email is unknown or the password is wrong.

#### Scenario: Successful login

- **GIVEN** a registered user
- **WHEN** they log in with the correct password
- **THEN** the response is `200` with `accessToken`, `refreshToken`, `tokenType` `Bearer` and `expiresIn`

#### Scenario: Unknown email and wrong password look the same

- **WHEN** one login uses an unknown email and another uses a known email with a wrong password
- **THEN** both return `401` with an identical body

### Requirement: Access token

The access token SHALL be a signed JWT with the user id as `sub`, the user's `role`, an issuer, an audience and an expiry of at most 15 minutes by default (configurable). Other services SHALL be able to verify it with the public key alone.

#### Scenario: Token carries identity and role

- **WHEN** an owner logs in and the access token is verified with the auth public key
- **THEN** verification succeeds and the claims contain the owner's id as `sub` and `role` `owner`

#### Scenario: Expired token

- **WHEN** a request presents an access token past its `exp`
- **THEN** it is rejected with `401`

### Requirement: Refresh token rotation

`POST /auth/refresh` with a valid, unexpired, unused refresh token SHALL return a new access token and a new refresh token, and SHALL mark the presented token as used. Each refresh token SHALL be usable once.

#### Scenario: Refresh issues a new pair

- **GIVEN** a refresh token from login
- **WHEN** the client calls refresh with it
- **THEN** the response is `200` with a new access token and a refresh token different from the one presented

#### Scenario: Expired refresh token

- **WHEN** a client presents a refresh token past its expiry
- **THEN** the response is `401`

### Requirement: Refresh token reuse detection

Presenting a refresh token that was already rotated or revoked SHALL be treated as theft. The request SHALL fail with `401`, and every refresh token in the same family (the chain that started at one login) SHALL be revoked.

#### Scenario: Old refresh token is reused

- **GIVEN** a user logged in (token R1) and refreshed (R1 → R2)
- **WHEN** anyone presents R1 again
- **THEN** the response is `401`, and a following refresh with R2 also returns `401`

#### Scenario: Other sessions are unaffected

- **GIVEN** the same user logged in on two devices (families A and B)
- **WHEN** reuse is detected in family A
- **THEN** refresh tokens from family B still work

### Requirement: Logout

`POST /auth/logout` with a refresh token SHALL revoke that token's whole family and return `204`. It SHALL return `204` even for an unknown or already revoked token.

#### Scenario: Refresh after logout

- **GIVEN** a user logged out with their refresh token
- **WHEN** that token is used to refresh
- **THEN** the response is `401`

### Requirement: Current user

`GET /auth/me` with a valid access token in the `Authorization: Bearer` header SHALL return the user's id, email, role and creation time. A missing, malformed or invalid token SHALL return `401`.

#### Scenario: Authenticated request

- **WHEN** a logged-in client calls `GET /auth/me` with their access token
- **THEN** the response is `200` with their id, email and role `client`

#### Scenario: No token

- **WHEN** `GET /auth/me` is called without an `Authorization` header
- **THEN** the response is `401`

### Requirement: Secrets never reach logs

The service SHALL NOT write passwords, password hashes, access tokens, refresh tokens or signing keys to logs, including request logs and error logs.

#### Scenario: Full flow leaves logs clean

- **WHEN** a user registers, logs in, refreshes, calls `/auth/me` and logs out, with logging at debug level
- **THEN** none of the password, the tokens or the private key appears in the captured log output

### Requirement: Configuration from environment

Database URL, RabbitMQ URL, JWT key pair, token lifetimes and seed passwords SHALL come only from environment variables, validated at startup. A missing or invalid required variable SHALL stop the service at startup with a message naming the variable, without printing its value.

#### Scenario: Missing signing key

- **WHEN** the service starts without `AUTH_JWT_PRIVATE_KEY`
- **THEN** it exits with a non-zero code and an error naming `AUTH_JWT_PRIVATE_KEY`

### Requirement: Development seed

A seed command SHALL create one user for each of the roles `client`, `owner`, `operator` and `superadmin`, with fixed emails and passwords taken from env. Running it again SHALL NOT create duplicates or fail. The seeded superadmin SHALL be able to log in without changing the password first.

#### Scenario: Seed is idempotent

- **WHEN** the seed runs twice against the same database
- **THEN** exactly four seed users exist, one per seeded role, and each can log in with its env password

### Requirement: Request correlation

Auth SHALL use an incoming `X-Request-Id` (1–128 characters of letters, digits, `-`, `_` or `.`) as the request id in its logs and generate a UUID otherwise, and SHALL log the trace id from a valid incoming `traceparent`, so a request can be followed from the gateway into Auth.

#### Scenario: Gateway request id in Auth logs

- **WHEN** Auth receives `GET /auth/me` with `X-Request-Id: abc-123`
- **THEN** Auth's log lines for that request carry `abc-123` as the request id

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
