# admin-console Specification

## Purpose

Gives platform staff their own app, separate from the public site, to review venues, block abusive accounts and manage other staff.

## Requirements

### Requirement: Staff sign-in

`/login` of the admin app SHALL sign a person in with email and password and land on the page named by a same-site `next` parameter, or on the moderation queue without one. There SHALL be no way to create an account from it. A person who is already signed in SHALL be redirected from `/login` to where signing in would have taken them.

#### Scenario: Moderator signs in

- **WHEN** a moderator signs in on `/login` without `next`
- **THEN** they land on `/venues` with the pending venues listed

#### Scenario: Back to the requested page

- **WHEN** an admin signs in on `/login?next=/users`
- **THEN** they land on `/users`

#### Scenario: Foreign redirect is ignored

- **WHEN** an admin signs in on `/login?next=https://evil.example`
- **THEN** they land on `/venues`

### Requirement: Failed sign-in

Wrong credentials SHALL show one generic message that does not say which field was wrong. A blocked or deactivated account SHALL be told that it cannot sign in. Every failure SHALL keep the typed email.

#### Scenario: Wrong password

- **GIVEN** the gateway answers the login with `401`
- **WHEN** the person submits the form
- **THEN** the page shows "Email or password is incorrect" and keeps the email

#### Scenario: Deactivated account

- **GIVEN** the gateway answers the login with `403` and type `account-blocked`
- **WHEN** the person submits the form
- **THEN** the page shows "This account can't sign in", and no session cookie is set

### Requirement: Change the temporary password

When the gateway answers a login with problem type `password-change-required`, `/login` SHALL stay open, say that the temporary password must be changed and ask for a new one. Submitting a valid new password SHALL change it and sign the person in. Neither password SHALL appear in a URL, a cookie or the HTML the server sends.

#### Scenario: First sign-in

- **GIVEN** a moderator created with a temporary password
- **WHEN** they sign in with it and then submit a valid new password
- **THEN** the password is changed and they land on `/venues`, without typing the temporary password twice

#### Scenario: New password is refused

- **GIVEN** the new password step
- **WHEN** the person submits a new password shorter than 10 characters, or one equal to the temporary password
- **THEN** the message from the gateway is shown next to the new password field, and they can try again

### Requirement: Staff only

Every page except `/login` SHALL require a session; a signed-out visitor SHALL be sent to `/login` with the requested path in `next`. A signed-in person whose role is not `superadmin`, `admin` or `moderator` SHALL get status `403` on every page, with a message that this app is for Reservo staff, a link to the public site and a "Sign out" control.

#### Scenario: Signed-out visitor

- **WHEN** a signed-out visitor opens `/venues?status=active`
- **THEN** they are redirected to `/login` and, after signing in, land on `/venues?status=active`

#### Scenario: Owner signs in to the admin app

- **WHEN** an owner signs in
- **THEN** the page has status `403`, says the app is for Reservo staff, links to the public site and offers "Sign out", and no venue, user or staff data is shown

### Requirement: Separate session

The admin app SHALL keep its session in its own `HttpOnly`, `SameSite=Lax` cookies, `Secure` outside development, so that signing in or out here has no effect on the public web app, and the reverse. An expired access token SHALL be refreshed without the person noticing. Signing out SHALL revoke the refresh token, clear both cookies even when the gateway is unreachable, and land on `/login`.

#### Scenario: Signed in to both apps

- **GIVEN** a browser signed in to the public web app as a client and to the admin app as an admin, on the same host
- **WHEN** the admin signs out of the admin app
- **THEN** the client is still signed in to the public web app

#### Scenario: Expired access token

- **GIVEN** an admin whose access cookie has expired and whose refresh token is valid
- **WHEN** they open `/users`
- **THEN** the page loads and both cookies hold the new pair

#### Scenario: Gateway down during sign-out

- **GIVEN** the gateway is unreachable
- **WHEN** an admin signs out
- **THEN** both cookies are cleared and they land on `/login`

### Requirement: Pages by role

The navigation SHALL show "Venues" and "Statistics" to all staff, and "Users" and "Staff" only to a superadmin and an admin. A moderator who opens `/users` or `/staff` SHALL get status `403` with a message that their role cannot open the page and a link to the moderation queue. They SHALL stay signed in.

#### Scenario: Moderator opens Users

- **WHEN** a moderator opens `/users`
- **THEN** the status is `403`, the page says their role can't open it and links to `/venues`

#### Scenario: Moderator opens Statistics

- **WHEN** a moderator follows "Statistics" in the navigation
- **THEN** `/stats` opens with the platform statistics

### Requirement: Moderation queue and venue list

`/venues` SHALL list pending venues, oldest first, with name, category, status and creation date, each linking to its review page. A status filter SHALL switch between pending, active, rejected, suspended and all venues, and SHALL be part of the URL. A next page SHALL be reachable while there is one.

#### Scenario: Queue

- **GIVEN** two pending venues and one active venue
- **WHEN** a moderator opens `/venues`
- **THEN** only the two pending venues are listed, the older one first

#### Scenario: Empty queue

- **GIVEN** no pending venue
- **WHEN** a moderator opens `/venues`
- **THEN** the page says that nothing is waiting for review

#### Scenario: Filter by status

- **WHEN** a moderator chooses "Suspended"
- **THEN** the URL is `/venues?status=suspended` and only suspended venues are listed

#### Scenario: Unknown status in the URL

- **WHEN** a moderator opens `/venues?status=nonsense`
- **THEN** the pending venues are listed

### Requirement: Venue review

`/venues/[venueId]` SHALL show a venue's name, category, time zone, currency, attributes, courts, services with duration and price, pricing rules, opening hours, exceptions, status and reason. Archived courts and services SHALL be marked. A superadmin and an admin SHALL also get a link to the owner's account in the user list. Text entered by the owner SHALL be shown as plain text. An unknown venue SHALL show the not-found page with status `404`.

#### Scenario: Review a pending venue

- **GIVEN** a pending venue with one court, one service and opening hours
- **WHEN** a moderator opens it
- **THEN** the court, the service with its price, and the hours are shown

#### Scenario: From a venue to its owner

- **GIVEN** a venue of the owner `spam@example.com`
- **WHEN** an admin follows the owner link on its page
- **THEN** the user list shows only `spam@example.com`

#### Scenario: Taken down with the owner

- **GIVEN** a venue suspended because its owner was blocked
- **WHEN** an admin opens it
- **THEN** the reason reads "The owner's account was blocked"

### Requirement: Moderation decisions

The review page SHALL offer only the decisions that the venue's status and the person's role allow: approve and reject for a pending venue (all staff), suspend for an active one and restore for a suspended one (superadmin and admin). Reject and suspend SHALL ask for a reason and say that the owner will see it. After a decision the page SHALL show the new status. When somebody else has already decided, the page SHALL say so and show the current status.

#### Scenario: Approve

- **GIVEN** a pending venue
- **WHEN** a moderator approves it
- **THEN** the page shows the status "Active" and no longer offers approve or reject

#### Scenario: Reject without a reason

- **GIVEN** the reject dialog of a pending venue
- **WHEN** a moderator submits it with an empty reason
- **THEN** the dialog stays open with an error next to the reason, and the venue stays pending

#### Scenario: Moderator on an active venue

- **WHEN** a moderator opens an active venue
- **THEN** no decision is offered

#### Scenario: Two moderators

- **GIVEN** two moderators with the same pending venue open
- **WHEN** one approves it and then the other rejects it
- **THEN** the second is told that the venue has already been decided, and sees the status "Active"

### Requirement: Users screen

`/users` SHALL list client and owner accounts, newest first, with email, role, creation date and whether they are blocked. It SHALL filter by part of an email and by role, with the filters in the URL, and offer a next page while there is one. Blocking SHALL need a confirmation that names the account and says that its sessions end and, for an owner, that their venues are taken down. Unblocking SHALL need a confirmation that says that an owner's venues stay down.

#### Scenario: Find and block an owner

- **GIVEN** an owner `spam@example.com`
- **WHEN** an admin searches for "spam", chooses "Block" and confirms
- **THEN** the row shows "Blocked" and offers "Unblock"

#### Scenario: Confirmation dismissed

- **WHEN** an admin opens the block confirmation and closes it
- **THEN** the account is not blocked

#### Scenario: Nothing found

- **WHEN** an admin searches for an email that no account has
- **THEN** the page says that no account matches

### Requirement: Staff screen

`/staff` SHALL list every staff account with email, role, creation date and whether it is deactivated. The form for a new account SHALL take an email, a temporary password and a role, offering `admin` and `moderator` to a superadmin and only `moderator` to an admin. "Deactivate" SHALL be offered only for accounts the person may deactivate, and SHALL need a confirmation that says it cannot be undone.

#### Scenario: Superadmin creates an admin

- **WHEN** the superadmin submits a new email, a valid temporary password and the role "Admin"
- **THEN** the account is in the list, and the page says that the person must change the password at first sign-in

#### Scenario: Email already used

- **GIVEN** the gateway answers the creation with `409`
- **WHEN** the form is submitted
- **THEN** the email field says that the address is already registered

#### Scenario: Admin sees what they may do

- **WHEN** an admin opens `/staff`
- **THEN** "Deactivate" is offered for active moderators only, and the form offers only the role "Moderator"

#### Scenario: Deactivated account

- **WHEN** an admin deactivates a moderator and confirms
- **THEN** the row shows "Deactivated" and offers no action

### Requirement: Refused and failed actions

An action the gateway refuses with `403` SHALL say that the person may not do it and change nothing. A lost session SHALL lead to `/login` with a way back to the page. An unreachable gateway SHALL give a message to try again, without technical details.

#### Scenario: Deactivated while working

- **GIVEN** an admin who was deactivated a minute ago and still has the user list open
- **WHEN** they confirm a block
- **THEN** the dialog says that they are not allowed to do this, and the account is not blocked

#### Scenario: Gateway down

- **GIVEN** the gateway is unreachable
- **WHEN** a moderator approves a venue
- **THEN** the page asks them to try again, and the venue stays pending

### Requirement: Private and accessible pages

Every page SHALL pass an automated WCAG 2.1 AA check and SHALL work by keyboard alone. No page SHALL be embeddable in a frame or indexable by search engines, and tokens SHALL NOT appear in HTML, client JavaScript or URLs.

#### Scenario: Axe

- **WHEN** the accessibility check runs on `/login`, `/venues`, `/venues/[venueId]`, `/users` and `/staff`, and on an open confirmation
- **THEN** it reports no violations

#### Scenario: Framed page

- **WHEN** any page is requested
- **THEN** the response forbids framing by every origin

### Requirement: Venue bookings for admins

`/venues/[venueId]/bookings` SHALL list a venue's upcoming bookings by start time, in the venue's time zone, with date, time, service, court, price, status and, for a cancelled one, who cancelled it and why. A next page SHALL be reachable while there is one. The venue's page SHALL link to it for a superadmin and an admin only. A moderator who opens it SHALL get status `403` as on other pages closed to their role.

#### Scenario: Admin opens the bookings of a suspended venue

- **GIVEN** a suspended venue in `Europe/Lisbon` with a confirmed booking tomorrow at 18:00 local time
- **WHEN** an admin follows "Bookings" on the venue's page
- **THEN** the booking is listed at 18:00 with the badge "Confirmed"

#### Scenario: Nothing upcoming

- **GIVEN** a venue with no upcoming booking
- **WHEN** an admin opens its bookings
- **THEN** the page says so and does not offer "Cancel all"

#### Scenario: Moderator

- **WHEN** a moderator opens a venue, then its bookings address
- **THEN** the venue's page has no link to the bookings, and the address answers `403`

### Requirement: Cancel one booking

Each upcoming `held` or `confirmed` booking SHALL offer "Cancel", with a dialog that asks for a reason and says that the client will see it and get a full refund. After confirming, the row SHALL show the new status and the reason. An empty reason SHALL keep the dialog open with an error and send nothing. When the booking can no longer be cancelled, the page SHALL say so.

#### Scenario: Cancel with a reason

- **WHEN** an admin cancels a confirmed booking with the reason "Venue closed"
- **THEN** the gateway receives that reason, and the row shows "Cancelled" and "Venue closed"

#### Scenario: Empty reason

- **WHEN** an admin confirms with an empty reason
- **THEN** the dialog stays open with an error next to the reason, and no request is sent

#### Scenario: Started meanwhile

- **GIVEN** the gateway answers `409`
- **WHEN** an admin confirms
- **THEN** the page says that the booking can no longer be cancelled

### Requirement: Cancel all future bookings

The bookings page SHALL offer "Cancel all" while the venue has upcoming bookings. The dialog SHALL name the venue, ask for one reason, say that every client is refunded in full and that this cannot be undone, and, for an active venue, warn that it keeps taking bookings until it is suspended. Afterwards the page SHALL say how many bookings were cancelled.

#### Scenario: Cancel all

- **GIVEN** a suspended venue with 3 upcoming confirmed bookings
- **WHEN** an admin confirms "Cancel all" with the reason "Venue closed"
- **THEN** the page says that 3 bookings were cancelled, and every row shows "Cancelled"

#### Scenario: Active venue

- **WHEN** an admin opens the dialog for an active venue
- **THEN** it warns that the venue still takes new bookings

#### Scenario: Gateway timed out

- **GIVEN** the gateway answers `504`
- **WHEN** an admin confirms
- **THEN** the dialog stays open with the typed reason, and says that some bookings may already be cancelled and that trying again is safe

### Requirement: Platform statistics page

`/stats` SHALL show accounts, venues by status, bookings by status, and paid and refunded amounts per currency. It SHALL offer the last 7, 30 and 90 days as links that keep the choice in the address, mark the current one, and use 30 days for a missing or unknown value. It SHALL say which numbers are for the period and which are current. The page SHALL pass an automated WCAG 2.1 AA check.

#### Scenario: Change the period

- **GIVEN** an admin on `/stats`
- **WHEN** they choose the last 7 days
- **THEN** the address is `/stats?days=7`, that choice is marked as current and the numbers are for 7 days

#### Scenario: A part is missing

- **GIVEN** the gateway answers with `payments` `null`
- **WHEN** an admin opens `/stats`
- **THEN** the payments section says its numbers are unavailable right now, and the other sections show theirs

#### Scenario: Nothing was paid

- **GIVEN** no payment in the period
- **WHEN** an admin opens `/stats`
- **THEN** the payments section says there were no payments in this period
