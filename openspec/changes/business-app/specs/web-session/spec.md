# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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

## REMOVED Requirements

### Requirement: Wrong role

**Reason**: The web app has no owner pages any more, so only the owner's side of this rule is left.
**Migration**: "Pages for players" here, and "Owners only" in `business-console`.
