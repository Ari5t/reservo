# Spec Delta

## MODIFIED Requirements

### Requirement: Quality gate runs on pull requests and main

CI SHALL run on every pull request that targets `main` and on every push to `main`. It SHALL run the format check, lint, typecheck, unit tests and integration tests, and SHALL fail if any of them fails. Integration tests follow the same affected-only rule as the other tasks.

#### Scenario: Pull request with a lint error

- **WHEN** a pull request adds code that breaks a lint rule
- **THEN** the CI run fails and the failing step names the workspace and the rule

#### Scenario: Clean pull request

- **WHEN** a pull request passes format, lint, typecheck, unit tests and integration tests
- **THEN** the CI run succeeds

#### Scenario: Failing integration test

- **WHEN** a pull request breaks refresh token reuse detection in `services/auth`
- **THEN** the integration test step fails and names `@reservo/auth`
