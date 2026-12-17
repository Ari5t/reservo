# Spec Delta

## MODIFIED Requirements

### Requirement: Component set

The entry SHALL export `Button`, `TextField`, `Select`, `Checkbox`, `ChipGroup`, `DateStrip`, `Calendar`, `TimeSlotGrid`, `Card`, `Badge`, `Dialog`, `Toast` and `Skeleton`. Components SHALL take data through props only and SHALL NOT fetch data or carry domain names.

#### Scenario: Exported names

- **WHEN** the built entry is imported
- **THEN** each of the thirteen components is a named export

### Requirement: Design tokens

Colors, spacing, radii, type, shadows and the focus ring SHALL be CSS custom properties with the `--sol-` prefix. Components SHALL style themselves only through these tokens, so an app can read the same values. The palette SHALL include an accent, a highlight for the one picked item, a second brand colour, a peak-hour set (fill, border, text) and a fill for each state colour.

#### Scenario: App reads a token

- **GIVEN** `solune-ui/styles.css` is loaded
- **WHEN** an app reads `--sol-color-accent` on the root element
- **THEN** it gets a color value

#### Scenario: Peak tokens exist

- **GIVEN** `solune-ui/styles.css` is loaded
- **WHEN** an app reads `--sol-color-peak-border` and `--sol-color-highlight`
- **THEN** each returns a color value in both themes

### Requirement: Button

`Button` SHALL run its action on click, Enter or Space. It SHALL offer `primary`, `secondary`, `ghost` and `danger` variants and a default and a large size. A disabled or pending button SHALL NOT run its action; a pending button SHALL announce that it is busy.

#### Scenario: Pending button

- **GIVEN** a button with `isPending`
- **WHEN** the user clicks it
- **THEN** its action does not run and assistive technology reports it as busy

#### Scenario: Ghost variant

- **GIVEN** a `ghost` button
- **WHEN** the user presses Enter on it
- **THEN** its action runs once

### Requirement: Calendar

`Calendar` SHALL let the user pick one date by pointer or arrow keys. Dates outside the given minimum and maximum, or marked unavailable, SHALL NOT be selectable and SHALL be shown muted, not struck through. Month and weekday names SHALL follow the locale.

#### Scenario: Date before minimum

- **GIVEN** a `Calendar` with minimum date 2027-01-10
- **WHEN** the user clicks 2027-01-09
- **THEN** the selection does not change

### Requirement: TimeSlotGrid

`TimeSlotGrid` SHALL show time slots, optionally in labelled groups, and let the user select one by pointer or arrow keys across all groups. Each slot SHALL show the label it is given and an optional secondary line. A slot marked peak SHALL look different from other slots and from the selected slot. A slot marked unavailable SHALL be shown but SHALL NOT be selectable. With no slots it SHALL show the given empty message.

#### Scenario: Pick a slot

- **GIVEN** slots "18:00" and "19:00", with "19:00" unavailable
- **WHEN** the user clicks "18:00", then clicks "19:00"
- **THEN** "18:00" stays selected and the selection-change handler was called once, with the key of "18:00"

#### Scenario: No slots

- **GIVEN** an empty slot list and the empty message "No free slots this day"
- **WHEN** the grid renders
- **THEN** it shows "No free slots this day"

#### Scenario: Groups

- **GIVEN** a group "Afternoon" with "16:00" and a group "Evening" with "18:00" marked peak
- **WHEN** the grid renders and the user moves with the arrow keys from "16:00"
- **THEN** both group labels are shown, focus reaches "18:00", and "18:00" is announced with its group

### Requirement: Display components

`Card` SHALL group content in a framed surface and, when given a cover, SHALL show it above the content as decoration hidden from assistive technology. `Badge` SHALL show a short label in a `neutral`, `success`, `warning`, `danger` or `peak` tone, with text that carries the meaning on its own. `Skeleton` SHALL show a placeholder that is hidden from assistive technology.

#### Scenario: Skeleton is silent

- **WHEN** a `Skeleton` renders
- **THEN** it is hidden from the accessibility tree

#### Scenario: Cover is silent

- **WHEN** a `Card` renders with a cover
- **THEN** the cover is hidden from the accessibility tree and the card content is not

## ADDED Requirements

### Requirement: Bundled fonts

The kit SHALL ship its font files and declare them in `solune-ui/styles.css`, so an app gets the kit's typefaces without loading fonts from a third-party host. Text SHALL fall back to a system face for characters the bundled fonts lack.

#### Scenario: No third-party font request

- **GIVEN** an app that loads only `solune-ui/styles.css`
- **WHEN** a component renders
- **THEN** its text uses the kit's typeface and the page makes no request to a font host outside the app

### Requirement: Checkbox

`Checkbox` SHALL render a labelled box that the user toggles by pointer or Space, and SHALL report the new state.

#### Scenario: Toggle by keyboard

- **GIVEN** an unchecked `Checkbox` labelled "Show archived venues"
- **WHEN** the user focuses it and presses Space
- **THEN** it is checked and the change handler receives `true`

### Requirement: ChipGroup

`ChipGroup` SHALL render a labelled group of toggle chips with one selected at a time, moved between with arrow keys, and SHALL report the selected key. A disabled chip SHALL be shown and SHALL NOT be selectable.

#### Scenario: Pick a chip by keyboard

- **GIVEN** a `ChipGroup` labelled "Court" with "Court 1" selected and "Court 2"
- **WHEN** the user presses the right arrow and then Space
- **THEN** "Court 2" is selected and the handler receives its key

#### Scenario: Disabled chip

- **GIVEN** "Court 4" is disabled
- **WHEN** the user clicks it
- **THEN** the selection does not change

### Requirement: DateStrip

`DateStrip` SHALL show a run of consecutive days from a start date, each with its localized weekday and day number, and let the user pick one by pointer or arrow keys. Days outside the given minimum and maximum SHALL be shown and SHALL NOT be selectable.

#### Scenario: Pick a day

- **GIVEN** a `DateStrip` of seven days from 2027-01-14 with 2027-01-14 selected
- **WHEN** the user clicks the day showing "16"
- **THEN** the change handler receives 2027-01-16

#### Scenario: Day past maximum

- **GIVEN** a maximum date of 2027-01-18
- **WHEN** the user clicks 2027-01-19
- **THEN** the selection does not change

### Requirement: Toast

The kit SHALL let an app show a short, non-blocking message with a title, an optional description and a `neutral`, `success` or `danger` tone. Toasts SHALL be announced to assistive technology without moving focus, and SHALL close by a close button or Escape.

#### Scenario: Announced without focus

- **WHEN** an app shows a toast titled "Slot held"
- **THEN** a live region announces "Slot held" and keyboard focus stays where it was

#### Scenario: Dismiss

- **GIVEN** a visible toast
- **WHEN** the user activates its close button
- **THEN** the toast is removed
