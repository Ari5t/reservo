# Spec Delta

## ADDED Requirements

### Requirement: Link to the business app

The header of every page SHALL have a "For business" link to the business app. The web app SHALL have no owner pages of its own.

#### Scenario: Visitor with a venue

- **WHEN** a signed-out visitor activates "For business" on `/`
- **THEN** the business app opens

#### Scenario: Old dashboard address

- **WHEN** anyone opens `/dashboard`
- **THEN** the status is `404` and the not-found page is shown
