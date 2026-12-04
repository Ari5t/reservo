# Spec Delta

## MODIFIED Requirements

### Requirement: Uniform root commands

The repository root SHALL provide `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, `pnpm build` and `pnpm format:check`, each running across every workspace that defines the task. `pnpm test` SHALL NOT need Docker; `pnpm test:integration` MAY start containers.

#### Scenario: Clean checkout passes all checks

- **GIVEN** a fresh clone and `pnpm install --frozen-lockfile`
- **WHEN** a developer runs `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm format:check`
- **THEN** each command exits with code 0

#### Scenario: A type error fails typecheck

- **WHEN** a workspace contains a TypeScript type error
- **THEN** `pnpm typecheck` exits with a non-zero code and names that workspace

#### Scenario: Unit tests run without Docker

- **GIVEN** the Docker daemon is stopped
- **WHEN** a developer runs `pnpm test`
- **THEN** it exits with code 0, and no test tries to start a container

#### Scenario: Integration tests run on demand

- **GIVEN** Docker is running
- **WHEN** a developer runs `pnpm test:integration`
- **THEN** each workspace that defines integration tests starts its own containers, runs the tests and removes the containers

## REMOVED Requirements

### Requirement: Shells contain no business logic

**Reason**: It described the state right after `bootstrap-monorepo`. Workspaces now gain real code one change at a time, starting with `auth`, `messaging` and `contracts`.
**Migration**: None. Workspaces without real code keep their placeholder entry point and smoke test until a change gives them real code.
