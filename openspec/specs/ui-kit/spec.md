# ui-kit Specification

## Purpose

Solune UI is Reservo's in-house component library. It gives apps accessible, themed building blocks for the booking screens through one public entry, and stays free of any domain or app code so it can be published on its own.

## Requirements

### Requirement: Public entry

Apps SHALL get every component from the `solune-ui` entry and every style from `solune-ui/styles.css`. The package SHALL ship ES modules, type declarations and one compiled stylesheet. Internal files SHALL NOT be importable by path.

#### Scenario: App imports a component

- **GIVEN** the package is built
- **WHEN** a TypeScript app imports `Button` from `solune-ui` and loads `solune-ui/styles.css`
- **THEN** the import type-checks and the button renders with its styles

#### Scenario: Deep import is refused

- **WHEN** an app imports `solune-ui/src/button/Button`
- **THEN** module resolution fails, because the package exports map does not expose that path

### Requirement: Component set

The entry SHALL export `Button`, `TextField`, `Select`, `Checkbox`, `ChipGroup`, `DateStrip`, `Calendar`, `TimeSlotGrid`, `Card`, `Badge`, `Dialog`, `Tabs`, `Toast` and `Skeleton`. Components SHALL take data through props only and SHALL NOT fetch data or carry domain names.

#### Scenario: Exported names

- **WHEN** the built entry is imported
- **THEN** each of the fourteen components is a named export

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

### Requirement: Light and dark themes

The kit SHALL provide a light and a dark theme. Without a `data-theme` attribute on the root element the theme SHALL follow the system color scheme. `data-theme="light"` or `data-theme="dark"` SHALL force that theme.

#### Scenario: System dark mode

- **GIVEN** the system prefers a dark color scheme and the root has no `data-theme`
- **WHEN** a component renders
- **THEN** it uses the dark theme colors

#### Scenario: Forced light theme

- **GIVEN** the system prefers a dark color scheme
- **WHEN** the root has `data-theme="light"`
- **THEN** components use the light theme colors

### Requirement: Accessibility

Every component SHALL pass an automated WCAG 2.1 AA check, color contrast included, in both themes. Every interactive component SHALL work by keyboard alone and SHALL show a visible focus ring on keyboard focus.

#### Scenario: Contrast in dark theme

- **WHEN** the accessibility check runs on any component story in the dark theme
- **THEN** it reports no violations

#### Scenario: Keyboard focus is visible

- **WHEN** a user moves focus to a `Button` with the Tab key
- **THEN** the button shows the focus ring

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

### Requirement: TextField

`TextField` SHALL render a labelled text input. When it has an error message and is invalid, the message SHALL be shown and linked to the input as its description. A password field given show and hide labels SHALL offer a reveal control: a labelled button that switches the input between hidden and plain text and reports its state.

#### Scenario: Invalid email

- **GIVEN** a `TextField` labelled "Email" with `isInvalid` and the error "Enter a valid email"
- **WHEN** it renders
- **THEN** the input is marked invalid and its accessible description includes "Enter a valid email"

#### Scenario: Reveal a password

- **GIVEN** a password `TextField` with a reveal control labelled "Show password"
- **WHEN** the user presses the control with Enter
- **THEN** the input shows its value as plain text, the control is labelled "Hide password", and focus stays on the control

### Requirement: Select

`Select` SHALL let the user pick one option from a list in a popup, by pointer or keyboard, and SHALL report the chosen option's key.

#### Scenario: Choose by keyboard

- **GIVEN** a `Select` labelled "Category" with options "Padel" and "Tennis"
- **WHEN** the user focuses it, opens it with Enter, moves down and presses Enter on "Tennis"
- **THEN** the selection-change handler receives the key of "Tennis" and the trigger shows "Tennis"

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

### Requirement: Dialog

`Dialog` SHALL open as a modal with a title, keep focus inside while open, close on Escape, and return focus to the element that opened it.

#### Scenario: Close with Escape

- **GIVEN** a dialog opened from a button
- **WHEN** the user presses Escape
- **THEN** the dialog closes and focus returns to that button

### Requirement: Display components

`Card` SHALL group content in a framed surface and, when given a cover, SHALL show it above the content as decoration hidden from assistive technology. `Badge` SHALL show a short label in a `neutral`, `success`, `warning`, `danger` or `peak` tone, with text that carries the meaning on its own. `Skeleton` SHALL show a placeholder that is hidden from assistive technology.

#### Scenario: Skeleton is silent

- **WHEN** a `Skeleton` renders
- **THEN** it is hidden from the accessibility tree

#### Scenario: Cover is silent

- **WHEN** a `Card` renders with a cover
- **THEN** the cover is hidden from the accessibility tree and the card content is not

### Requirement: Story and tests for every component

Every exported component SHALL have Storybook stories for its states. Every story SHALL run as an automated test in a real browser, with its interaction steps and the accessibility check, as part of the package's unit tests.

#### Scenario: A story fails its accessibility check

- **WHEN** a story renders an element with a contrast violation
- **THEN** the package's `test` task fails and names that story

### Requirement: Visual regression

Every story SHALL be screenshotted in the light and the dark theme, after its interaction steps finish, and compared with a committed baseline image. CI SHALL fail when a screenshot differs from its baseline or a story has no baseline. Baselines SHALL be produced in the same pinned Linux browser environment that CI uses.

#### Scenario: Token change restyles a component

- **GIVEN** baselines committed for every story
- **WHEN** a pull request changes `--sol-color-accent`
- **THEN** the visual check fails, names the changed stories and their themes, and keeps the diff images as a CI artifact

#### Scenario: New story without a baseline

- **WHEN** a pull request adds a story and no baseline for it
- **THEN** the visual check fails and names the story

#### Scenario: Baselines updated

- **GIVEN** an intended visual change
- **WHEN** the developer runs the documented baseline update command and commits the new images
- **THEN** the visual check passes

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

### Requirement: Tabs

`Tabs` SHALL show a labelled list of tabs with one selected and the panel of the selected tab. The user SHALL move between tabs with arrow keys and select with Enter or Space or by pointer. The selected key SHALL be controllable from props, and a change SHALL be reported.

#### Scenario: Switch by keyboard

- **GIVEN** `Tabs` with "Sign in" selected and "Create account"
- **WHEN** the user focuses "Sign in", presses the right arrow and then Enter
- **THEN** "Create account" is selected, its panel is shown and the change handler receives its key
