# web-session Specification

## Purpose

Lets a person sign up, sign in and sign out of the Reservo web app, and keeps their session on the web server so that pages and actions call the gateway as that user without exposing tokens to the browser.

## Requirements

### Requirement: Sign up

The `/register` page SHALL create a client account through the gateway and then sign the person in. Field errors from the gateway SHALL be shown next to the matching field. Any other failure SHALL be shown as a page-level message.

#### Scenario: New account

- **WHEN** a person submits `/register` with a new email and a valid password
- **THEN** the account is created, the person is signed in and lands on `/`

#### Scenario: Email already used

- **GIVEN** the gateway answers the registration with `409`
- **WHEN** the person submits the form
- **THEN** the page stays on `/register` and shows that the email is already registered

### Requirement: Sign in

The `/login` page SHALL sign a person in with email and password. After signing in, the person SHALL land on the page named by a same-site `next` parameter, or on `/` without one. Wrong credentials SHALL show one generic message that does not say which field was wrong.

#### Scenario: Back to the page that needed sign-in

- **WHEN** a person signs in on `/login?next=/bookings`
- **THEN** they land on `/bookings`

#### Scenario: Foreign redirect is ignored

- **WHEN** a person signs in on `/login?next=https://evil.example`
- **THEN** they land on `/`

#### Scenario: Wrong password

- **GIVEN** the gateway answers the login with `401`
- **WHEN** the person submits the form
- **THEN** the page shows "Email or password is incorrect"

### Requirement: Tokens stay on the server

The access and refresh tokens SHALL be stored only in `HttpOnly`, `SameSite=Lax` cookies, `Secure` outside development. Tokens SHALL NOT appear in HTML, client JavaScript or URLs.

#### Scenario: Signed-in page source

- **GIVEN** a signed-in person
- **WHEN** any page is loaded
- **THEN** neither token appears in the HTML or in a script-readable cookie

### Requirement: Session refresh

When the access token is missing or expired and a refresh token is present, the web server SHALL refresh the pair through the gateway once, before the page or action runs. If the refresh fails, both cookies SHALL be cleared and the person treated as signed out.

#### Scenario: Expired access token

- **GIVEN** a person whose access cookie has expired and whose refresh token is valid
- **WHEN** they open `/bookings`
- **THEN** the page loads with their bookings and both cookies hold the new pair

#### Scenario: Revoked refresh token

- **GIVEN** the gateway answers the refresh with `401`
- **WHEN** the person opens `/bookings`
- **THEN** both cookies are cleared and they are sent to `/login?next=/bookings`

### Requirement: Pages that need a session

`/bookings` and every page under it SHALL require a signed-in person. Without a session the web app SHALL redirect to `/login` with the requested path in `next`. Search and venue pages SHALL work without a session.

#### Scenario: Signed-out visitor opens My bookings

- **WHEN** a signed-out visitor opens `/bookings`
- **THEN** they are redirected to `/login?next=/bookings`

### Requirement: Sign out

Signing out SHALL revoke the refresh token through the gateway, clear both cookies and land on `/`. The cookies SHALL be cleared even when the gateway call fails.

#### Scenario: Gateway down during sign-out

- **GIVEN** the gateway is unreachable
- **WHEN** a signed-in person signs out
- **THEN** both cookies are cleared and they land on `/`

### Requirement: Client IP reaches the gateway

Every gateway request from the web server SHALL carry the visitor's IP in `X-Forwarded-For`, so that the gateway's per-IP rate limit applies to visitors and not to the web server.

#### Scenario: Forwarded IP

- **WHEN** a visitor from `203.0.113.7` loads `/`
- **THEN** the gateway request for venues carries `X-Forwarded-For: 203.0.113.7`
