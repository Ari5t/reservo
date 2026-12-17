# Spec Delta

## MODIFIED Requirements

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

The `/login` page SHALL sign a person in with email and password. After signing in, the person SHALL land on the page named by a same-site `next` parameter; without one, an owner SHALL land on `/dashboard` and anyone else on `/`. Wrong credentials SHALL show one generic message that does not say which field was wrong. A person who is already signed in SHALL be redirected from `/login` to where signing in would have taken them.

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
- **THEN** they land on `/dashboard`

#### Scenario: Already signed in

- **GIVEN** a signed-in client
- **WHEN** they open `/login?next=/bookings`
- **THEN** they are redirected to `/bookings`

#### Scenario: Password can be revealed

- **GIVEN** a typed password on the sign-in form
- **WHEN** the person activates "Show password"
- **THEN** the password is shown as text and the control is labelled "Hide password"

## ADDED Requirements

### Requirement: Booking context on sign-in

When `next` is a venue page with a chosen slot, `/login` SHALL show that slot's venue, court, date and time in the venue's time zone, and price, and the submit buttons SHALL read "Sign in and hold slot" and "Create account and hold slot". A `next` whose slot is no longer free or cannot be read SHALL show the page without the context.

#### Scenario: Context shown

- **GIVEN** `next` points at Padel Club Lisboa with Court 1 on 2027-01-15 at 18:00 Lisbon time, priced 5200 EUR minor units
- **WHEN** a signed-out visitor opens `/login?next=<that page>`
- **THEN** the page shows "Padel Club Lisboa", "Court 1", the date, `18:00` and `€52`, and the button reads "Sign in and hold slot"

#### Scenario: Plain sign-in

- **WHEN** a visitor opens `/login` without `next`
- **THEN** no booking context is shown and the button reads "Sign in"

### Requirement: Wrong role

A gateway `403` SHALL NOT be treated as a lost session. A signed-in person who opens a page meant for another role SHALL stay signed in and see that the page is for that other role, with a link to their own home and a "Sign out" control.

#### Scenario: Owner opens My bookings

- **GIVEN** a signed-in owner
- **WHEN** they open `/bookings`
- **THEN** the page says it is for players and offers "Go to dashboard" and "Sign out", and the owner is not redirected to `/login`

#### Scenario: Client opens the dashboard

- **GIVEN** a signed-in client
- **WHEN** they open `/dashboard`
- **THEN** the page says it is for venue owners and offers "Find a court" and "Sign out"
