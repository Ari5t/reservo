# Spec Delta

## ADDED Requirements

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
