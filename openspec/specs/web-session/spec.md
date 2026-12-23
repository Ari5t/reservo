# web-session Specification

## Purpose

Lets a person sign up, sign in and sign out of the Reservo web app, and keeps their session on the web server so that pages and actions call the gateway as that user without exposing tokens to the browser.

## Requirements

### Requirement: Sign up

`/login` SHALL offer a "Create account" tab that creates a client account through the gateway and then signs the person in. Switching between the "Sign in" and "Create account" tabs SHALL keep the typed email. `/register` SHALL redirect to `/login?mode=register`, keeping `next`. Field errors from the gateway SHALL be shown next to the matching field. Any other failure SHALL be shown as a page-level message.

#### Scenario: New account

- **WHEN** a person submits the "Create account" tab with a new email and a valid password and no `next`
- **THEN** the account is created, the person is signed in and lands on `/`

#### Scenario: Email already used

- **GIVEN** the gateway answers the registration with `409`
- **WHEN** the person submits the form
- **THEN** the "Create account" tab stays open and shows that the email is already registered

#### Scenario: Email kept across tabs

- **GIVEN** a person typed `ana@example.com` on the "Sign in" tab
- **WHEN** they switch to "Create account"
- **THEN** the email field holds `ana@example.com`

#### Scenario: Old address

- **WHEN** a person opens `/register?next=/bookings`
- **THEN** they are redirected to `/login?mode=register&next=%2Fbookings` and the "Create account" tab is selected

### Requirement: Sign in

The `/login` page SHALL sign a person in with email and password. After signing in, the person SHALL land on the page named by a same-site `next` parameter; without one, on `/`. Wrong credentials SHALL show one generic message that does not say which field was wrong. A person who is already signed in SHALL be redirected from `/login` to where signing in would have taken them.

#### Scenario: Back to the page that needed sign-in

- **WHEN** a person signs in on `/login?next=/bookings`
- **THEN** they land on `/bookings`

#### Scenario: Foreign redirect is ignored

- **WHEN** a client signs in on `/login?next=https://evil.example`
- **THEN** they land on `/`

#### Scenario: Wrong password

- **GIVEN** the gateway answers the login with `401`
- **WHEN** the person submits the form
- **THEN** the page shows "Email or password is incorrect"

#### Scenario: Owner home

- **WHEN** an owner signs in on `/login` without `next`
- **THEN** they land on `/`, where the header links to the business app

#### Scenario: Already signed in

- **GIVEN** a signed-in client
- **WHEN** they open `/login?next=/bookings`
- **THEN** they are redirected to `/bookings`

#### Scenario: Password can be revealed

- **GIVEN** a typed password on the sign-in form
- **WHEN** the person activates "Show password"
- **THEN** the password is shown as text and the control is labelled "Hide password"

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

### Requirement: Booking context on sign-in

When `next` is a venue page with a chosen slot, `/login` SHALL show that slot's venue, court, date and time in the venue's time zone, and price, and the submit buttons SHALL read "Sign in and hold slot" and "Create account and hold slot". A `next` whose slot is no longer free or cannot be read SHALL show the page without the context.

#### Scenario: Context shown

- **GIVEN** `next` points at Padel Club Lisboa with Court 1 on 2027-01-15 at 18:00 Lisbon time, priced 5200 EUR minor units
- **WHEN** a signed-out visitor opens `/login?next=<that page>`
- **THEN** the page shows "Padel Club Lisboa", "Court 1", the date, `18:00` and `€52`, and the button reads "Sign in and hold slot"

#### Scenario: Plain sign-in

- **WHEN** a visitor opens `/login` without `next`
- **THEN** no booking context is shown and the button reads "Sign in"

### Requirement: Account that may not sign in

When the gateway refuses a login with `403`, `/login` SHALL show that this account cannot sign in here, instead of the wrong-credentials message.

#### Scenario: Blocked account

- **GIVEN** the gateway answers the login with `403`
- **WHEN** the person submits the form
- **THEN** the page shows "This account can't sign in here", sets no session cookie and keeps the typed email

### Requirement: Simultaneous requests share one refresh

Requests that present the same refresh token to the web server at the same time, or within 10 seconds after it was refreshed successfully, SHALL cause one refresh at the gateway and SHALL all receive the same new token pair. A failed refresh SHALL NOT be reused for later requests.

#### Scenario: Two tabs with an expired access token

- **GIVEN** a person whose access cookie has expired and whose refresh token is valid
- **WHEN** two tabs load `/bookings` at the same moment
- **THEN** both pages load, the gateway receives one refresh, and the person stays signed in

#### Scenario: Request sent just before the new cookies arrived

- **GIVEN** a refresh that succeeded 5 seconds ago
- **WHEN** another request arrives with the old refresh token
- **THEN** it gets the pair from that refresh, and the gateway receives no second one

#### Scenario: Old token after the window

- **GIVEN** a refresh that succeeded more than 10 seconds ago
- **WHEN** a request arrives with the old refresh token
- **THEN** the token is sent to the gateway, which refuses it, and both cookies are cleared

#### Scenario: Gateway fails once

- **GIVEN** a refresh that failed because the gateway was unreachable
- **WHEN** a later request presents the same refresh token and the gateway is back
- **THEN** the token is sent to the gateway again

### Requirement: Session lost before a form is submitted

When a person submits a form after their session has ended, every Reservo app SHALL send them to its `/login` with the page they were on in `next`, and SHALL NOT show the error page or carry out the change.

#### Scenario: Cancel after the session ended

- **GIVEN** a client on `/bookings` with the cancel dialog open, whose session cookies are gone
- **WHEN** they confirm the cancellation
- **THEN** they land on `/login?next=%2Fbookings`, and the booking is not cancelled

#### Scenario: Refresh still works

- **GIVEN** the same dialog, an expired access token and a valid refresh token
- **WHEN** the client confirms
- **THEN** the session is refreshed once and the booking is cancelled

### Requirement: Pages for players

A gateway `403` SHALL NOT be treated as a lost session. A signed-in owner who opens a page meant for players SHALL stay signed in and see, with status `403`, that the page is for players, with a link to the business app and a "Sign out" control.

#### Scenario: Owner opens My bookings

- **GIVEN** a signed-in owner
- **WHEN** they open `/bookings`
- **THEN** the page says it is for players and offers "Go to Reservo for business" and "Sign out", and the owner is not redirected to `/login`
