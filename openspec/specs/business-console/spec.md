# business-console Specification

## Purpose

Gives venue owners their own app, separate from the public site, to sign up, set up and maintain their venues, follow moderation and see bookings.

## Requirements

### Requirement: Owner sign-up

`/register` of the business app SHALL create an owner account through the gateway and then sign the person in. Field errors from the gateway SHALL be shown next to the matching field, and any other failure as a page-level message. A failure SHALL keep the typed email.

#### Scenario: New owner

- **WHEN** a person submits `/register` with a new email and a valid password
- **THEN** an account with the role `owner` is created, the person is signed in and lands on `/venues`

#### Scenario: Email already used

- **GIVEN** the gateway answers the registration with `409`
- **WHEN** the person submits the form
- **THEN** the page says that the email is already registered and keeps the email

### Requirement: Owner sign-in

`/login` SHALL sign a person in with email and password and land on the page named by a same-site `next` parameter, or on `/venues` without one. Wrong credentials SHALL show one generic message; an account the gateway refuses with `403` SHALL be told that it cannot sign in. A person who is already signed in SHALL be redirected from `/login` and `/register` to where signing in would have taken them.

#### Scenario: Back to the requested page

- **WHEN** a signed-out owner opens `/venues/new` and signs in
- **THEN** they land on `/venues/new`

#### Scenario: Foreign redirect is ignored

- **WHEN** an owner signs in on `/login?next=https://evil.example`
- **THEN** they land on `/venues`

#### Scenario: Wrong password

- **GIVEN** the gateway answers the login with `401`
- **WHEN** the person submits the form
- **THEN** the page shows "Email or password is incorrect" and keeps the email

#### Scenario: Blocked owner

- **GIVEN** the gateway answers the login with `403`
- **WHEN** the person submits the form
- **THEN** the page shows "This account can't sign in", and no session cookie is set

### Requirement: Owners only

Every page except `/login` and `/register` SHALL require a signed-in owner. A signed-out visitor SHALL be sent to `/login` with the requested path in `next`. Any other role SHALL see, with status `403`, that this app is for venue owners, with a link to the public site and a "Sign out" control.

#### Scenario: Client opens the business app

- **GIVEN** a person signed in to the business app with a client account
- **WHEN** they open `/venues`
- **THEN** the status is `403`, and the page links to the public site and offers "Sign out"

#### Scenario: Signed-out visitor

- **WHEN** a signed-out visitor opens `/venues`
- **THEN** they are redirected to `/login?next=/venues`

### Requirement: Separate session

The business app SHALL keep its own session in `HttpOnly`, `SameSite=Lax` cookies that no other Reservo app reads or changes. Signing out SHALL revoke the refresh token, clear only these cookies and land on `/login`. No other site SHALL be able to show the app in a frame.

#### Scenario: Signed in to two apps

- **GIVEN** a person signed in to the web app and the business app in one browser
- **WHEN** they sign out of the business app
- **THEN** they are still signed in to the web app

#### Scenario: Framed page

- **WHEN** another site puts a page of the business app in a frame
- **THEN** the browser refuses to show it

### Requirement: Venue list

`/venues` SHALL list the owner's venues with name, category and moderation status, archived ones marked, each linking to its page. It SHALL offer "New venue".

#### Scenario: Several venues

- **GIVEN** an owner with an active, a pending and an archived venue
- **WHEN** they open `/venues`
- **THEN** all three are listed with "Active", "In review" and "Archived"

#### Scenario: First visit

- **GIVEN** an owner without venues
- **WHEN** they open `/venues`
- **THEN** the page says there are no venues yet and offers "New venue"

### Requirement: Create a venue

`/venues/new` SHALL create a venue from a name, a category (padel or tennis), a city, a time zone and a currency, and then open the venue's page. The form SHALL say that the time zone and the currency cannot be changed later, and SHALL offer only currencies with two decimal places.

#### Scenario: New venue

- **WHEN** an owner submits a valid form
- **THEN** the venue is created with the city among its attributes, and its page shows "In review"

#### Scenario: Missing name

- **WHEN** an owner submits the form with a blank name
- **THEN** no venue is created, the error is next to the name, and the other values are kept

#### Scenario: Submitted twice

- **WHEN** the same form is submitted twice before the first answer
- **THEN** one venue is created

### Requirement: Moderation status

A venue's page SHALL show its status and what it means for clients. A rejected or suspended venue SHALL show the reason. A rejected venue SHALL offer "Send for review again", which returns it to the moderation queue.

#### Scenario: Resubmit after a rejection

- **GIVEN** a venue rejected with "The address is missing"
- **WHEN** its owner opens it, reads the reason and activates "Send for review again"
- **THEN** the venue shows "In review" and no reason

#### Scenario: Suspended venue

- **GIVEN** a suspended venue
- **WHEN** its owner opens it
- **THEN** the page shows the reason and offers no way to resubmit

#### Scenario: Status changed meanwhile

- **GIVEN** the gateway answers the resubmission with `409`
- **WHEN** the owner activates "Send for review again"
- **THEN** the page says the status has changed and shows the current one

#### Scenario: Owner was blocked

- **GIVEN** a venue whose reason is `owner_blocked`
- **WHEN** its owner opens it
- **THEN** the reason is shown as a sentence, not as the code

### Requirement: What is missing

While a venue that is not archived has no active court, no active service on an active court, or no opening hours, its page SHALL list what is missing before clients can book, each item linking to the page that fixes it.

#### Scenario: New venue

- **GIVEN** a venue without courts, services and hours
- **WHEN** its owner opens it
- **THEN** all three are listed with links

#### Scenario: Complete venue

- **GIVEN** a venue with a court, a service on it and opening hours
- **WHEN** its owner opens it
- **THEN** nothing is listed as missing

### Requirement: Edit and archive a venue

An owner SHALL be able to change a venue's name, category and city; its other attributes SHALL stay unchanged. "Archive" SHALL ask for confirmation, saying that it cannot be undone and that existing bookings stay. An archived venue SHALL be readable without any control that changes it.

#### Scenario: Other attributes survive

- **GIVEN** a venue with the attributes city "Lisbon" and parking `true`
- **WHEN** its owner changes the city to "Porto"
- **THEN** the venue has the city "Porto" and parking `true`

#### Scenario: Archive

- **WHEN** an owner activates "Archive" and confirms
- **THEN** the venue shows "Archived", its bookings are still listed, and no page of it offers a change

#### Scenario: Confirmation dismissed

- **WHEN** an owner opens the confirmation and presses Escape
- **THEN** no request is sent

### Requirement: Courts

`/venues/[venueId]/courts` SHALL list the venue's courts, archived ones marked, and let the owner add, rename and, after a confirmation, archive one. A court SHALL have a name, an optional surface and whether it is indoor; its other attributes SHALL stay unchanged.

#### Scenario: Add a court

- **WHEN** an owner adds "Court 1" with the surface "clay" and indoor
- **THEN** the list shows it with both details

#### Scenario: Archive a court

- **WHEN** an owner archives "Court 1" and confirms
- **THEN** it is marked as archived and can no longer be edited

### Requirement: Services

`/venues/[venueId]/services` SHALL list the venue's services, archived ones marked, and let the owner add, edit and, after a confirmation, archive one. A service SHALL have a name, a duration, a start step, a capacity, a base price and the active courts it runs on. With no active court, the page SHALL point to the courts page instead of the form.

#### Scenario: Add a service

- **WHEN** an owner of a EUR venue adds "Padel 60" with 60 minutes, step 30, 4 players, price `28.50` and "Court 1"
- **THEN** the gateway receives the base price 2850, and the list shows the service with `€28.50`

#### Scenario: Invalid price

- **WHEN** an owner enters the price `28.505`, `-1` or `abc`
- **THEN** nothing is sent, the error is next to the price, and the other values are kept

#### Scenario: Service on an archived court

- **GIVEN** a service on "Court 1" and the archived "Court 2"
- **WHEN** its owner changes only the name
- **THEN** the change is saved, and the service runs on "Court 1"

### Requirement: Peak prices

A service's page SHALL list its peak prices with weekdays, time window and price, and let the owner add and remove one. A window that overlaps another on the same weekday SHALL be refused with a message that says so.

#### Scenario: Add a peak price

- **WHEN** an owner adds Monday to Friday, `18:00–22:00`, price `36`
- **THEN** the list shows the days, the window and `€36`

#### Scenario: Overlap

- **GIVEN** the gateway answers with `409`
- **WHEN** the owner adds the price
- **THEN** the page says it overlaps another peak price, and what was typed is kept

### Requirement: Opening hours

`/venues/[venueId]/schedule` SHALL let the owner set, for each weekday, no interval (closed) or one or more, and save the week as a whole. An interval that ends at midnight SHALL be possible. Overlapping or reversed intervals SHALL be refused, naming the weekday, with everything typed kept.

#### Scenario: Split day

- **WHEN** an owner sets Monday to `07:00–12:00` and `15:00–00:00`, leaves Sunday empty and saves
- **THEN** after a reload Monday shows both intervals, the second until midnight, and Sunday is closed

#### Scenario: Overlap

- **WHEN** an owner sets Tuesday to `08:00–14:00` and `13:00–20:00` and saves
- **THEN** the error names Tuesday, and the saved hours are unchanged

### Requirement: Closures and special hours

The schedule page SHALL list exceptions from today onward in the venue's time zone and let the owner add and remove one. An exception SHALL have a date, a target (the whole venue or one active court) and either a closure or its own intervals. A second exception for the same date and target SHALL be refused with a message that says so.

#### Scenario: Holiday

- **WHEN** an owner adds a closure of the whole venue on 2027-12-25
- **THEN** the list shows that date, "Whole venue" and "Closed"

#### Scenario: Special hours for one court

- **WHEN** an owner adds `10:00–14:00` on 2027-12-24 for "Court 1"
- **THEN** the list shows that date, "Court 1" and the interval

#### Scenario: Same date twice

- **GIVEN** the gateway answers with `409`
- **WHEN** the owner adds the exception
- **THEN** the page says there already is one for that date and target

### Requirement: Venue bookings list

`/venues/[venueId]/bookings` SHALL list the venue's bookings from a chosen date, today by default, in the venue's time zone. Each row SHALL show date and time, service, court, price and a status badge. A cancelled booking SHALL also show who cancelled it and the reason, when they are known. "Load more" SHALL fetch the next page.

#### Scenario: Bookings in venue time

- **GIVEN** a venue in `Europe/Lisbon` with a confirmed booking from `2027-01-15T18:00:00Z` to `19:00:00Z` on "Court 1" for "Padel 60 min"
- **WHEN** the owner opens its bookings page with the date 2027-01-15
- **THEN** a row shows `18:00–19:00`, "Padel 60 min", "Court 1", the price and the badge "Confirmed"

#### Scenario: No bookings

- **GIVEN** no bookings from the chosen date
- **WHEN** the page renders
- **THEN** it says there are no bookings from that date

#### Scenario: Cancelled by the client

- **GIVEN** a booking that its client cancelled
- **WHEN** the page renders
- **THEN** its row says that the client cancelled it

### Requirement: Someone else's venue

Every page of a venue the owner does not own, or with a malformed id, SHALL show the not-found page with status `404`.

#### Scenario: Foreign venue

- **GIVEN** the gateway answers the venue request with `404`
- **WHEN** the owner opens any page of that venue
- **THEN** the status is `404` and the not-found page is shown

### Requirement: Failed changes

When the gateway is unreachable or answers `5xx` or `429`, a submitted form SHALL stay open with what was typed and a message to try again; a page SHALL show a plain error with a retry. No raw problem details SHALL be shown.

#### Scenario: Gateway down while saving

- **GIVEN** the gateway is unreachable
- **WHEN** an owner saves a new service
- **THEN** the form keeps its values and says that the change was not saved

### Requirement: Accessible business app

Every page SHALL pass an automated WCAG 2.1 AA check, open dialogs included, and SHALL work by keyboard alone.

#### Scenario: Opening hours by keyboard

- **WHEN** an owner adds an interval, fills it in, removes another and saves using only the keyboard
- **THEN** the hours are saved, and the focus is never lost to the top of the page

### Requirement: Cancel a client's booking

Each `held` or `confirmed` booking in the list that has not started SHALL offer "Cancel". It SHALL open a dialog that names the booking, asks for a reason, and says that the client will see the reason and get a full refund. After confirming, the list SHALL show the new status with the reason. When the booking can no longer be cancelled, the page SHALL say so and show its current status.

#### Scenario: Cancel with a reason

- **GIVEN** a confirmed booking tomorrow at 18:00 on "Court 1"
- **WHEN** the owner cancels it with the reason "Court flooded"
- **THEN** the gateway receives that reason, and the row shows "Cancelled" and "Court flooded" with no "Cancel"

#### Scenario: Empty reason

- **WHEN** the owner confirms with an empty reason
- **THEN** the dialog stays open with an error next to the reason, and no request is sent

#### Scenario: Dialog dismissed

- **WHEN** the owner opens the dialog and presses Escape
- **THEN** no request is sent

#### Scenario: Not cancellable

- **GIVEN** a cancelled booking, an expired one, and a confirmed one that has started
- **WHEN** the list renders
- **THEN** none of them offers "Cancel"

#### Scenario: Started meanwhile

- **GIVEN** the gateway answers the cancellation with `409`
- **WHEN** the owner confirms
- **THEN** the page says that the booking can no longer be cancelled

#### Scenario: Gateway down

- **GIVEN** the gateway is unreachable
- **WHEN** the owner confirms with a reason
- **THEN** the dialog stays open with the typed reason and a message to try again

### Requirement: Owner statistics page

The navigation SHALL link to `/stats`, which SHALL list the owner's venues with the confirmed bookings, the cancelled bookings and the revenue per currency of each, for bookings made in the period. It SHALL offer the last 7, 30 and 90 days as links that keep the choice in the address, mark the current one, and use 30 days for a missing or unknown value. The page SHALL pass an automated WCAG 2.1 AA check.

#### Scenario: Two venues

- **GIVEN** an owner with a venue that earned 80 EUR from 2 confirmed bookings and a venue without bookings
- **WHEN** they open `/stats`
- **THEN** both venues are listed, the first with 2 confirmed and €80, the second with 0 confirmed and no revenue

#### Scenario: Change the period

- **WHEN** the owner chooses the last 90 days
- **THEN** the address is `/stats?days=90`, that choice is marked as current and the numbers are for 90 days

#### Scenario: No venues

- **GIVEN** an owner without venues
- **WHEN** they open `/stats`
- **THEN** the page says there are no venues yet and offers "New venue"

### Requirement: Websites for the widget

Each venue that is not archived SHALL have a "Widget" page where the owner edits the list of websites that may show it, one per line. A line SHALL be reduced to its origin, and `https://` SHALL be added when no scheme is typed. A line that is no valid website SHALL be refused with a message naming it, keeping what was typed. The page SHALL say that `www.` and other subdomains are listed separately, and that without a website the widget is shown nowhere.

#### Scenario: Add websites

- **WHEN** an owner saves the lines `club.example` and `https://www.club.example/book`
- **THEN** the saved list is `https://club.example` and `https://www.club.example`

#### Scenario: Invalid line

- **WHEN** an owner saves the line `*.club.example`
- **THEN** the page says that this line is not a valid website, keeps the text, and nothing is saved

### Requirement: Widget builder

The "Widget" page SHALL let the owner choose the block, light or dark, an accent color and a corner style, and SHALL show a live preview and the snippet for exactly that choice, with a "Copy" control that confirms the copy. An accent color that cannot be read on the chosen theme SHALL be refused with a message, and the preview and the snippet SHALL keep the last readable one.

#### Scenario: Snippet follows the choice

- **GIVEN** the widget page of venue V
- **WHEN** the owner chooses the block "Next free slots", the dark theme and the round corners
- **THEN** the preview shows that block in that style, and the snippet has V's id and those choices as `data-` attributes

#### Scenario: Unreadable accent

- **WHEN** the owner chooses a pale yellow accent on the light theme
- **THEN** the page says the color is too light to read, and the snippet does not contain it

#### Scenario: Accessible page

- **WHEN** the accessibility check runs on the page
- **THEN** it reports no WCAG 2.1 AA violations

#### Scenario: Venue in review

- **GIVEN** a venue that is not active
- **WHEN** its owner opens the page
- **THEN** the builder works, and the page says visitors see the widget only after the venue is approved

### Requirement: Console frame

Every page of a signed-in owner, a missing page and a failed page included, SHALL show the same frame: the brand, a named navigation with "Venues" and "Statistics", "Sign out", and a link that skips to the content. The section the page belongs to SHALL be marked as current. On a phone the navigation SHALL open from a menu button. Sign-in, sign-up and the forbidden page SHALL show no console navigation.

#### Scenario: Current section

- **WHEN** an owner opens the courts page of a venue
- **THEN** "Venues" is marked as current in the navigation and "Statistics" is not

#### Scenario: Navigate on a phone

- **GIVEN** a 375 px wide screen
- **WHEN** the owner opens the menu and chooses "Statistics"
- **THEN** the statistics page is shown and the menu is closed

#### Scenario: Missing page keeps the frame

- **WHEN** an owner opens a venue that is not theirs
- **THEN** the status is `404` and the navigation is still offered

### Requirement: Venue sections as tabs

The pages of one venue SHALL share its name, status and a row of links to its sections, with the current section marked. An archived venue SHALL NOT offer "Widget".

#### Scenario: Current tab

- **WHEN** an owner opens `/venues/[venueId]/schedule`
- **THEN** "Schedule" is marked as the current page among the sections

### Requirement: Usable on a phone

At a width of 375 px no page SHALL scroll sideways as a whole; a wide table SHALL scroll inside its own frame.

#### Scenario: Schedule on a phone

- **GIVEN** a 375 px wide screen
- **WHEN** an owner opens the schedule of a venue with two intervals on Monday
- **THEN** every field and button of Monday is within the screen width

#### Scenario: Bookings on a phone

- **GIVEN** a 375 px wide screen and a venue with bookings
- **WHEN** an owner opens the bookings page
- **THEN** the page does not scroll sideways and the table does

### Requirement: Compact week

The opening hours SHALL show one row per weekday, with the intervals of a day side by side where they fit, and times in the 24-hour clock.

#### Scenario: Whole week in view

- **GIVEN** a venue with one interval on every weekday and a 1280 by 800 screen
- **WHEN** its owner opens the schedule page
- **THEN** the seven rows together are at most 560 px high

### Requirement: Copy Monday to all days

The opening hours form SHALL offer to copy Monday's intervals to the other six days. Copying SHALL change only the form until it is saved, and SHALL be announced.

#### Scenario: Same hours all week

- **GIVEN** Monday is `08:00–22:00` and the other days are closed
- **WHEN** the owner copies Monday to all days and saves
- **THEN** the saved hours are `08:00–22:00` on all seven days

#### Scenario: Copy without saving

- **WHEN** the owner copies Monday to all days and reloads without saving
- **THEN** the hours are as they were before

### Requirement: Add in a dialog

Courts, peak prices and closures SHALL each be added from an "Add" button beside their list, in a dialog. A refused submission SHALL keep the dialog open with what was typed and the reason. A successful one SHALL close it, show the new item in the list, confirm it with an announced message, and return the focus to the "Add" button.

#### Scenario: Add a court

- **WHEN** an owner opens the dialog, enters "Court 3" and submits
- **THEN** the dialog closes, "Court 3" is in the list, a message confirms it and the focus is on the "Add" button

#### Scenario: Refused closure

- **GIVEN** the gateway answers with `409`
- **WHEN** the owner submits a closure
- **THEN** the dialog stays open with the typed date and says there already is one for that date and target

#### Scenario: Dismissed

- **WHEN** the owner types a name and presses Escape
- **THEN** no request is sent, and the dialog is empty when opened again

### Requirement: Choose the bookings date

The bookings page SHALL offer the start date as a field that can be typed or picked from a calendar popup. The list SHALL change only once the date is complete, and the address SHALL keep the choice.

#### Scenario: Pick a date

- **GIVEN** the bookings page from 2027-01-15
- **WHEN** the owner opens the calendar and picks January 20, 2027
- **THEN** the address has `date=2027-01-20` and the list starts there

#### Scenario: Type a year

- **WHEN** the owner types the year 2027 digit by digit
- **THEN** no list is requested for the years 2, 20 or 202

### Requirement: Statistics totals

Above the venues, `/stats` SHALL show the confirmed bookings, the cancelled bookings and the revenue of all listed venues together. Amounts in different currencies SHALL NOT be added up.

#### Scenario: Two currencies

- **GIVEN** a venue with 2 confirmed bookings and €80 and a venue with 1 confirmed booking and UAH 900
- **WHEN** their owner opens `/stats`
- **THEN** the totals show 3 confirmed bookings and both amounts separately
