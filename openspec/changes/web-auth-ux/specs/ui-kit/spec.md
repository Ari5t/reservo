# Spec Delta

## MODIFIED Requirements

### Requirement: Component set

The entry SHALL export `Button`, `TextField`, `Select`, `Checkbox`, `ChipGroup`, `DateStrip`, `Calendar`, `TimeSlotGrid`, `Card`, `Badge`, `Dialog`, `Tabs`, `Toast` and `Skeleton`. Components SHALL take data through props only and SHALL NOT fetch data or carry domain names.

#### Scenario: Exported names

- **WHEN** the built entry is imported
- **THEN** each of the fourteen components is a named export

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

## ADDED Requirements

### Requirement: Tabs

`Tabs` SHALL show a labelled list of tabs with one selected and the panel of the selected tab. The user SHALL move between tabs with arrow keys and select with Enter or Space or by pointer. The selected key SHALL be controllable from props, and a change SHALL be reported.

#### Scenario: Switch by keyboard

- **GIVEN** `Tabs` with "Sign in" selected and "Create account"
- **WHEN** the user focuses "Sign in", presses the right arrow and then Enter
- **THEN** "Create account" is selected, its panel is shown and the change handler receives its key
