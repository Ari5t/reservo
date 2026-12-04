# ci-pipeline Specification

## Purpose

Defines the automated quality gate on GitHub that every pull request and every push to `main` must pass before code is trusted.

## Requirements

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

### Requirement: Affected-only runs on pull requests

On pull requests, lint, typecheck and test SHALL run only for workspaces changed since the merge base with `main` and the workspaces that depend on them. On pushes to `main`, they SHALL run for all workspaces.

#### Scenario: Change in one service

- **WHEN** a pull request changes only files in `services/booking`
- **THEN** CI runs lint, typecheck and test for `@reservo/booking` and skips unrelated workspaces

#### Scenario: Change in a shared tooling package

- **WHEN** a pull request changes `packages/tsconfig`
- **THEN** CI runs the tasks for every workspace that depends on it

### Requirement: Reproducible installs in CI

CI SHALL install dependencies with the pinned pnpm version and a frozen lockfile, and SHALL fail if the lockfile does not match `package.json` files.

#### Scenario: Lockfile out of date

- **WHEN** a pull request changes a dependency without updating `pnpm-lock.yaml`
- **THEN** the install step fails

### Requirement: Compose file stays valid

CI SHALL validate `infra/docker-compose.yml` with `.env.example` values and SHALL fail on an invalid file.

#### Scenario: Broken compose file

- **WHEN** a pull request introduces invalid syntax in `infra/docker-compose.yml`
- **THEN** the compose validation step fails

### Requirement: Local stack smoke test

CI SHALL start the local stack from `.env.example`, wait until every container is healthy and check per-service database isolation. CI SHALL fail if any container does not become healthy or isolation does not hold.

#### Scenario: Init script regression

- **WHEN** a pull request breaks the database init script
- **THEN** the stack smoke test fails

### Requirement: Least-privilege and no secrets

The CI workflow SHALL use read-only repository permissions and SHALL NOT require any repository secrets to pass.

#### Scenario: Pull request from a fork

- **WHEN** a pull request comes from a fork without access to secrets
- **THEN** the quality gate still runs to completion
