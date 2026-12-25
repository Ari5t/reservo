# Spec Delta

## MODIFIED Requirements

### Requirement: Component set

The entry SHALL export `Button`, `TextField`, `Select`, `Checkbox`, `ChipGroup`, `DateStrip`, `Calendar`, `TimeSlotGrid`, `Card`, `Badge`, `Dialog`, `Tabs`, `Toast`, `Skeleton`, `Table`, `Pagination`, `Stat`, `EmptyState`, `AppShell`, `NavTabs`, `Link`, `Menu`, `TextArea`, `TimeField`, `DatePicker`, `Switch`, `IconButton`, `Alert` and `Tooltip`. Components SHALL take data through props only and SHALL NOT fetch data or carry domain names.

#### Scenario: Exported names

- **WHEN** the built entry is imported
- **THEN** each of the twenty-nine components is a named export

### Requirement: Button

`Button` SHALL run its action on click, Enter or Space. It SHALL offer `primary`, `secondary`, `ghost` and `danger` variants and a small, a default and a large size. A disabled or pending button SHALL NOT run its action; a pending button SHALL announce that it is busy.

#### Scenario: Pending button

- **GIVEN** a button with `isPending`
- **WHEN** the user clicks it
- **THEN** its action does not run and assistive technology reports it as busy

#### Scenario: Ghost variant

- **GIVEN** a `ghost` button
- **WHEN** the user presses Enter on it
- **THEN** its action runs once

#### Scenario: Small size

- **GIVEN** a small and a default button side by side
- **WHEN** they render
- **THEN** the small one is lower than the default one and at least 24 by 24 CSS pixels

### Requirement: Select

`Select` SHALL let the user pick one option from a list in a popup, by pointer or keyboard, and SHALL report the chosen option's key. It SHALL accept a description and, when it is invalid and has an error message, SHALL show the message and link it to the control.

#### Scenario: Choose by keyboard

- **GIVEN** a `Select` labelled "Category" with options "Padel" and "Tennis"
- **WHEN** the user focuses it, opens it with Enter, moves down and presses Enter on "Tennis"
- **THEN** the selection-change handler receives the key of "Tennis" and the trigger shows "Tennis"

#### Scenario: Invalid select

- **GIVEN** a `Select` labelled "Category" that is invalid with the error "Choose a category"
- **WHEN** it renders
- **THEN** the message is shown and the control's accessible description includes "Choose a category"

## ADDED Requirements

### Requirement: Table

`Table` SHALL show rows under column headers with a caption that names it. A column SHALL be able to align to the end, to hold the row's header and to hide its header visually while keeping it for assistive technology. A cell SHALL accept any content. With no rows it SHALL show the given empty content instead of the table. It SHALL render from a server component.

#### Scenario: Read a row

- **GIVEN** a table captioned "Users" with columns "Email" (row header) and "Role" and one row
- **WHEN** it renders
- **THEN** it is exposed as a table named "Users", and the "Role" cell is announced with its column header and the row's email

#### Scenario: No rows

- **GIVEN** a table with no rows and empty content "No users found"
- **WHEN** it renders
- **THEN** "No users found" is shown and no table is exposed

### Requirement: Wide tables scroll inside themselves

A `Table` wider than its container SHALL scroll horizontally inside its own frame, SHALL NOT widen the page, and its scroll area SHALL be reachable and scrollable by keyboard.

#### Scenario: Table on a phone

- **GIVEN** a seven-column table in a 320 px wide container
- **WHEN** the user tabs to it and presses the right arrow
- **THEN** the table content scrolls and the page does not

### Requirement: Pagination

`Pagination` SHALL be a named navigation landmark with a link to the first page and a link to the next page, each shown only when given. It SHALL render nothing when neither is given.

#### Scenario: Last page

- **GIVEN** a first-page link and no next-page link
- **WHEN** it renders
- **THEN** the navigation holds only the first-page link

#### Scenario: Single page

- **GIVEN** neither link
- **WHEN** it renders
- **THEN** no navigation landmark is exposed

### Requirement: Stat

`Stat` SHALL show one labelled figure with an optional hint, and SHALL expose the label and the value as a term and its description.

#### Scenario: Read a figure

- **GIVEN** a `Stat` with label "Confirmed", value "12" and hint "Last 30 days"
- **WHEN** it renders
- **THEN** "12" is exposed as the description of the term "Confirmed", and the hint is shown

### Requirement: EmptyState

`EmptyState` SHALL show a title and optionally a description and an action, for a list or page with nothing in it. It SHALL NOT add a heading to the page outline.

#### Scenario: Empty list with an action

- **GIVEN** the title "No courts yet" and an "Add court" button as the action
- **WHEN** it renders
- **THEN** the title and the button are shown and no heading is exposed

### Requirement: AppShell

`AppShell` SHALL frame a console page with a brand, a named navigation, an actions area and the main content, and SHALL mark the current navigation item for assistive technology. On a wide screen the navigation SHALL be a side column. Its first focusable element SHALL be a link that skips to the main content.

#### Scenario: Current section

- **GIVEN** navigation items "Venues" (current) and "Statistics"
- **WHEN** the shell renders on a wide screen
- **THEN** both links are visible in the named navigation and only "Venues" is announced as the current page

#### Scenario: Skip to content

- **WHEN** the user presses Tab once and then Enter
- **THEN** focus moves to the main content

### Requirement: AppShell on a narrow screen

On a narrow screen `AppShell` SHALL hide the side column and show a labelled menu button that opens the same navigation in a modal panel. The panel SHALL close on Escape and on choosing an item, and Escape SHALL return focus to the button.

#### Scenario: Open and close the menu

- **GIVEN** a 375 px wide screen
- **WHEN** the user presses the menu button and then Escape
- **THEN** the navigation links are shown, then hidden, and focus is on the menu button

### Requirement: NavTabs

`NavTabs` SHALL show a named navigation of links to sibling pages styled as tabs, and SHALL mark the current one visually and as the current page. Links that do not fit SHALL be reachable by scrolling the row, without widening the page.

#### Scenario: Current tab

- **GIVEN** links "Overview" and "Schedule" with "Schedule" current
- **WHEN** they render
- **THEN** both are links inside the named navigation and only "Schedule" is announced as the current page

### Requirement: Link

`Link` SHALL navigate to its address by click or Enter, in an `inline`, a `quiet` or a `button` appearance. `inline` SHALL be underlined; `button` SHALL look like a secondary `Button` and SHALL still be exposed as a link. When the app provides its router, navigation SHALL go through it.

#### Scenario: Link that looks like a button

- **GIVEN** a `button` link "Load more"
- **WHEN** it renders
- **THEN** it is exposed as a link, not as a button

#### Scenario: App router

- **GIVEN** an app-provided router
- **WHEN** the user presses Enter on a link to "/venues"
- **THEN** the router receives "/venues" and the page does not reload

### Requirement: Menu

`Menu` SHALL open a list of actions from a trigger, by pointer or keyboard, and SHALL report the chosen action's key once. An item SHALL be able to be disabled, or marked as dangerous. Escape SHALL close the menu and return focus to the trigger.

#### Scenario: Choose an action by keyboard

- **GIVEN** a menu with "Edit" and "Archive"
- **WHEN** the user opens it with Enter, moves to "Archive" and presses Enter
- **THEN** the handler receives the key of "Archive" once, the menu closes and focus is on the trigger

#### Scenario: Disabled action

- **GIVEN** "Archive" is disabled
- **WHEN** the user clicks it
- **THEN** the handler is not called

### Requirement: TextArea

`TextArea` SHALL render a labelled multi-line input with an optional description and a given number of rows, and SHALL show and link an error message the way `TextField` does.

#### Scenario: Invalid text

- **GIVEN** a `TextArea` labelled "Websites" that is invalid with the error "Line 2 is not a web address"
- **WHEN** it renders
- **THEN** the input is marked invalid and its accessible description includes the error

### Requirement: TimeField

`TimeField` SHALL let the user type a time of day by segments or change a segment with the arrow keys, in the locale's 12 or 24 hour clock unless one is forced, and SHALL report the time. It SHALL be only as wide as a time needs. It SHALL show and link an error message the way `TextField` does.

#### Scenario: Type a time

- **GIVEN** an empty 24-hour `TimeField` labelled "From"
- **WHEN** the user focuses it and types "0730"
- **THEN** the change handler last receives 07:30

#### Scenario: Two fields in a row

- **GIVEN** two time fields side by side in a 320 px wide container
- **WHEN** they render
- **THEN** they fit on one line

### Requirement: DatePicker

`DatePicker` SHALL let the user type a date by segments or pick it from a calendar popup, and SHALL report the date. Dates outside the given minimum and maximum SHALL NOT be selectable in the popup, and a typed one SHALL mark the field invalid. It SHALL show and link an error message the way `TextField` does.

#### Scenario: Pick from the popup

- **GIVEN** a `DatePicker` labelled "Date" with 2027-01-14 selected
- **WHEN** the user opens the calendar and clicks 2027-01-16
- **THEN** the change handler receives 2027-01-16, the popup closes and focus returns to the field

#### Scenario: Typed date before the minimum

- **GIVEN** a minimum date of 2027-01-10
- **WHEN** the value becomes 2027-01-09 by typing
- **THEN** the field is marked invalid

### Requirement: Switch

`Switch` SHALL render a labelled on/off control that the user toggles by pointer or Space, SHALL be exposed as a switch and SHALL report the new state. On and off SHALL differ by more than color.

#### Scenario: Toggle by keyboard

- **GIVEN** a `Switch` labelled "Open" that is off
- **WHEN** the user focuses it and presses Space
- **THEN** it is on and the change handler receives `true`

### Requirement: IconButton

`IconButton` SHALL run its action like `Button`, show only an icon, and SHALL require a text label that names it for assistive technology. It SHALL offer the `secondary`, `ghost` and `danger` variants and a small and a default size.

#### Scenario: Named by its label

- **GIVEN** an `IconButton` with a cross icon and the label "Remove hours"
- **WHEN** it renders
- **THEN** it is exposed as a button named "Remove hours" and the icon is hidden from assistive technology

### Requirement: Alert

`Alert` SHALL show an inline message with an optional title and an optional action in an `info`, `success`, `warning` or `danger` tone. The tone SHALL be shown by an icon as well as color. A `danger` alert SHALL be announced at once; other tones SHALL be announced politely.

#### Scenario: Refused form

- **WHEN** a `danger` alert "Could not save the hours" appears
- **THEN** it is exposed as an alert and focus stays where it was

#### Scenario: Saved form

- **WHEN** a `success` alert "Saved" appears
- **THEN** it is exposed as a status, not as an alert

### Requirement: Tooltip

`Tooltip` SHALL show a short text next to its trigger on hover and on keyboard focus, SHALL link the text to the trigger as its description, and SHALL close on Escape.

#### Scenario: Shown on focus

- **GIVEN** a button with the tooltip "Clients cannot book archived courts"
- **WHEN** the user tabs to the button and then presses Escape
- **THEN** the text is shown and describes the button, then is hidden

### Requirement: One field anatomy

`TextField`, `TextArea`, `Select`, `TimeField` and `DatePicker` SHALL share one label, description and error style and one control height, `TextArea` excepted, so mixed fields line up in a row.

#### Scenario: Mixed row

- **GIVEN** a `TextField`, a `Select` and a `DatePicker` in one row
- **WHEN** they render
- **THEN** their controls have the same top and the same height
