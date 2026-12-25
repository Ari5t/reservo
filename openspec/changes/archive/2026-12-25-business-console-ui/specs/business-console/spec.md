# Spec Delta

## ADDED Requirements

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
