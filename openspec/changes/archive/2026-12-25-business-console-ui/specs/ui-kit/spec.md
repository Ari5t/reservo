# Spec Delta

## ADDED Requirements

### Requirement: Hidden table caption

`Table` SHALL be able to hide its caption visually while the caption still names the table for assistive technology.

#### Scenario: Caption repeated by a heading

- **GIVEN** a table captioned "Courts" with its caption hidden
- **WHEN** it renders
- **THEN** it is exposed as a table named "Courts" and the caption is not visible

### Requirement: Link router options

`Link` SHALL pass the router options it is given to the app's router together with the address.

#### Scenario: Keep the scroll position

- **GIVEN** an app-provided router and a link to "/list" with the option `scroll: false`
- **WHEN** the user activates it
- **THEN** the router receives "/list" and that option
