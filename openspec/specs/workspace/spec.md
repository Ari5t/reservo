# workspace Specification

## Purpose

Defines the shape of the Reservo monorepo: where code lives, how workspaces are named, and the shared quality rules every workspace follows.

## Requirements

### Requirement: Workspace layout

The repository SHALL contain one workspace per folder listed in `docs/architecture.md`: `apps/web`; `services/{gateway,auth,catalog,booking,payments,notifications,reviews,ai}`; `packages/{ui,contracts,messaging,observability,api-client,web-session,mcp-server}`. Shared tooling SHALL live in workspaces under `packages/`.

#### Scenario: All architecture folders are workspaces

- **WHEN** a developer runs `pnpm ls -r --depth -1` from the repository root
- **THEN** every folder listed in the requirement appears as a workspace

### Requirement: Workspace naming

Every workspace SHALL be named `@reservo/<folder-name>`, except `packages/ui`, which SHALL be named `solune-ui`.

#### Scenario: UI kit keeps its npm name

- **WHEN** a developer reads `packages/ui/package.json`
- **THEN** its `name` is `solune-ui`

#### Scenario: Service names are scoped

- **WHEN** a developer reads `services/booking/package.json`
- **THEN** its `name` is `@reservo/booking`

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

### Requirement: Shared TypeScript, lint and format rules

Every workspace SHALL extend the shared TypeScript preset with strict mode on, and SHALL be linted by the shared ESLint config. Prettier SHALL format the whole repository from one root config.

#### Scenario: Strict mode cannot be skipped

- **WHEN** a workspace's `tsconfig.json` is read
- **THEN** it extends a shared preset that sets `"strict": true`

#### Scenario: Unformatted file fails the format check

- **WHEN** a committed file is not Prettier-formatted
- **THEN** `pnpm format:check` exits with a non-zero code and lists that file

### Requirement: UI kit import boundary

Code in `packages/ui` SHALL NOT import from `apps/*`, `services/*` or any `@reservo/*` workspace. Lint SHALL report such an import as an error.

#### Scenario: UI kit imports an app file

- **WHEN** a file in `packages/ui/src` imports from `@reservo/web` or a relative path into `apps/`
- **THEN** `pnpm lint` fails with an error that names the restricted import

#### Scenario: App imports the UI kit

- **WHEN** a file in `apps/web` imports from `solune-ui`
- **THEN** lint reports no boundary error

### Requirement: Pinned toolchain

The repository SHALL declare the Node.js major version and the exact pnpm version it supports, and installs SHALL fail on a lockfile mismatch in CI.

#### Scenario: Wrong pnpm version

- **WHEN** a developer runs install with Corepack enabled
- **THEN** Corepack uses the pnpm version from the root `packageManager` field
