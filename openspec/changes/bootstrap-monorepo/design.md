# Design

## Context

The repository has no commits and no code: only `docs/architecture.md`, `CLAUDE.MD` and OpenSpec config. The local toolchain is Node 24 and pnpm 12. See proposal.md (Why) for motivation and the specs for the requirements. The constraints from the architecture doc: each service owns its database, `packages/ui` must stay extractable, CI tests only changed packages, and no secrets live in code.

## Goals / Non-Goals

**Goals:**

- Every later change adds code into a ready workspace, without touching root tooling.
- A shared rule (TS preset, lint rule) changes in one place and reaches every workspace through the dependency graph, so Turborepo's affected detection sees it.

**Non-Goals:**

- No framework scaffolding (NestJS, Next.js, Storybook, Drizzle). The change that first needs a framework adds it, so its config is shaped by real code.
- No remote Turborepo cache and no Docker images of services.

## Decisions

### D1. pnpm workspaces + Turborepo 2, toolchain pinned

`packageManager: pnpm@12.16.1` in the root `package.json` (used through Corepack), `engines.node: ">=24 <25"` and `.nvmrc` = `24`. Turborepo runs `lint`, `typecheck`, `test` and `build` per workspace, with caching on. `format:check` is a root script (`prettier --check .`), not a Turbo task: it is one fast pass and has no per-workspace inputs.
_Alternatives:_ Nx is heavier and has more conventions than a solo project needs. Plain `pnpm -r` has no caching and no affected detection.

### D2. Versions in a pnpm catalog

Shared dev dependencies (`typescript`, `eslint`, `typescript-eslint`, `jest`, `@swc/jest`, `@swc/core`, `@types/jest`, `@types/node`) are declared once in the `catalog:` section of `pnpm-workspace.yaml`. Each workspace references them with `catalog:`. Each workspace still lists its own dev tools, so its scripts find the binaries without relying on hoisting.
_Alternative:_ keep tools only in the root `package.json`. That works through hoisting, but workspaces would no longer declare what they use, and the setup breaks the day a package is extracted (`solune-ui`).

### D3. Tooling as workspaces: `@reservo/tsconfig`, `@reservo/eslint-config`, `@reservo/jest-config`

Every workspace depends on these through `workspace:*`. This puts them in Turborepo's graph, so a change to a preset marks every dependent workspace as affected (see the `ci-pipeline` spec).

- `tsconfig`: `base.json` (strict, `noUncheckedIndexedAccess`, `module`/`moduleResolution: NodeNext`, ES2023), `node.json` for services and node packages, `react-library.json` for `packages/ui`, `nextjs.json` for `apps/web` (`moduleResolution: Bundler`, `jsx: preserve`).
- `eslint-config`: flat config built on `typescript-eslint` recommended, plus `eslint-config-prettier`. A `ui` export adds the boundary rule (D4).
- `jest-config`: a preset with the `@swc/jest` transform and `testEnvironment: node`.
  Each workspace has a one-line `eslint.config.mjs`, `jest.config.mjs` and `tsconfig.json` that re-export or extend these.
  _Alternative:_ root-only configs. That is fewer files, but changing them would not mark any workspace as affected.

### D4. UI boundary with `no-restricted-imports`

The `ui` export applies `no-restricted-imports` to `packages/ui/src/**`. It blocks the `@reservo/*` patterns and relative paths that reach `apps/` or `services/`. This is the smallest rule that enforces Boundary Rule 1 in the architecture doc. A unit test in `@reservo/eslint-config` runs ESLint's `Linter` API on fixture snippets and proves both outcomes: a blocked import and an allowed one.
_Alternative:_ `eslint-plugin-boundaries` models element types, but it adds a dependency and its own config for one rule. We can switch later if more boundaries appear.

### D5. Jest with SWC

The architecture doc names Jest. `@swc/jest` transforms TypeScript without a type check (typecheck is its own task), so it is much faster than `ts-jest`. Every shell has one smoke test that imports its placeholder entry point. This keeps `pnpm test` meaningful from day one and proves each workspace's config resolves.
_Alternative:_ Vitest is faster still and fits Storybook later. We don't take it because the doc already chose Jest, and NestJS tooling defaults to Jest.

### D5a. Placeholder modules

Each shell's `src/index.ts` exports one constant: `export const name = '@reservo/booking'`. The workspace is `"type": "module"` and `"private": true`, except `solune-ui`, which stays private until its first release. No `build` script yet: `turbo build` is defined but there is nothing to build until a workspace needs output.

### D6. Compose in `infra/`, driven by root scripts

`infra/docker-compose.yml` follows the architecture tree. Compose looks for `.env` next to the compose file, so root scripts pass it explicitly:

- `infra:up`: `docker compose --env-file .env -f infra/docker-compose.yml up -d --wait`
- `infra:down`: the same with `down`
- `infra:reset`: the same with `down -v`

`--wait` blocks until healthchecks pass, which CI reuses.

- **Postgres:** the `pgvector/pgvector` image with a pinned `pg16` tag. Healthcheck: `pg_isready`.
- **Redis:** a pinned `redis` image. Healthcheck: `redis-cli ping`.
- **RabbitMQ:** `rabbitmq:4-management`. Healthcheck: `rabbitmq-diagnostics -q ping`.
- Required variables use `${VAR:?message}`, so a missing `.env` fails loudly (local-infrastructure spec).
- Ports are published as `127.0.0.1:<host>:<container>`, and host ports come from `.env` to avoid clashes.

### D7. Database per service through an init script

`infra/postgres/init/01-service-databases.sh` runs once on an empty volume. For each of `auth`, `catalog`, `booking`, `payments`, `notifications`, `reviews` and `ai`, it creates a role with a password from `<SERVICE>_DB_PASSWORD`, creates a database owned by that role, and runs `REVOKE CONNECT ON DATABASE … FROM PUBLIC`. `gateway` gets no database. Extensions (`vector`, `btree_gist`) are not created here: each service's migrations create what it needs, which keeps them self-contained. `infra/scripts/check-db-isolation.sh` proves own-DB access succeeds and cross-DB access fails. CI runs it (D8), and developers can run it locally.
_Alternative:_ one shared database with a schema per service. It is simpler, but it contradicts the architecture doc and weakens the isolation the portfolio is meant to show.

### D8. CI workflow

One workflow, `.github/workflows/ci.yml`, triggered on `pull_request` to `main` and `push` to `main`, with `permissions: contents: read` and `concurrency` that cancels superseded runs. Two jobs:

- `quality`: checkout with `fetch-depth: 0`, `pnpm/action-setup` (version from `packageManager`), `actions/setup-node` with the pnpm cache, `pnpm install --frozen-lockfile`, `pnpm format:check`. Then `pnpm turbo run lint typecheck test --affected` on PRs and the same without `--affected` on `main`. Turborepo reads the PR base from `GITHUB_BASE_REF`.
- `infra-smoke`: `cp .env.example .env`, `docker compose … config -q` (validation), `pnpm infra:up`, `check-db-isolation.sh`, and `infra:down -v` with `if: always()`.

Pin actions to major versions (`@v4`). Moving to SHA pinning is a later hardening step.

### D9. ADR

`docs/adr/0001-monorepo-tooling.md` records D1–D3 and D5 in short form. D7 follows directly from the architecture doc and needs no ADR.

## Risks / Trade-offs

- [`--affected` misses changes to root files such as `turbo.json` or the root `package.json`] → list them in `globalDependencies` in `turbo.json`, so a change there invalidates every task.
- [`solune-ui` has a dev dependency on `@reservo/*` tooling, which makes extraction harder] → it covers only config files, not `src`. On extraction we inline the three presets; this is noted in ADR 0001.
- [pgvector image tag drift changes Postgres minor versions under us] → pin an exact tag. Renovate can bump it later.
- [The init script runs only on an empty volume, so edits to it don't apply to existing developers] → document `pnpm infra:reset` in the README; CI always starts fresh.
- [Shells with trivial smoke tests give false confidence] → accepted. They prove the wiring only, and each domain change replaces them with real tests.

## Migration Plan

The repository has no commits yet. Before implementation: make the initial commit (docs, OpenSpec config) on `main`, then branch `bootstrap-monorepo` (one change per branch). Rollback means deleting the branch, since nothing is deployed.
