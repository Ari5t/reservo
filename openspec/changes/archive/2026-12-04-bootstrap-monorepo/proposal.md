# Proposal

## Why

The repository has only docs and OpenSpec config. Every later phase 1 change (Auth, Catalog, Booking, Solune UI, …) needs a shared workspace, shared lint/type/format rules, local infrastructure and a CI gate. Setting them up once, before any business logic, keeps each later change focused on its domain.

**Phase:** 1 (Booking core), groundwork.
**Services touched:** all of them, as empty shells only: `gateway`, `auth`, `catalog`, `booking`, `payments`, `notifications`, `reviews`, `ai`. No service gets endpoints, schemas or business logic in this change.

## What Changes

- Root pnpm workspace + Turborepo with the `lint`, `typecheck`, `test`, `build` and `format` tasks.
- Folder layout from `docs/architecture.md`, every workspace an empty shell (a `package.json`, a `tsconfig.json`, a placeholder `src/index.ts` and one smoke test):
  - `apps/web`
  - `services/{gateway,auth,catalog,booking,payments,notifications,reviews,ai}`
  - `packages/{ui,contracts,messaging,observability,api-client,mcp-server}`
- Shared tooling packages: `packages/tsconfig` (TypeScript presets), `packages/eslint-config` (flat config, including the `packages/ui` import boundary), `packages/jest-config` (Jest preset). Prettier config at the root.
- `infra/docker-compose.yml` with PostgreSQL 16 + pgvector, Redis and RabbitMQ (with the management UI). An init script gives each service its own database and DB user. The compose file reads credentials from `.env` (gitignored), and `.env.example` documents the variables.
- GitHub Actions CI on pull requests and on pushes to `main`: format check, lint, typecheck and test. On pull requests it runs only for affected workspaces (Turborepo).
- Repo hygiene: `.gitignore`, `.nvmrc`, `engines`, `packageManager`, `.editorconfig`, rename `CLAUDE.MD` → `CLAUDE.md`, ADR 0001 on monorepo tooling.

Out of scope: NestJS and Next.js scaffolding, Drizzle, DB schemas and migrations, Storybook, Docker images of services, CD/deploy, observability containers (Jaeger, Langfuse), Changesets/npm publishing. Each comes with the change that first needs it.

## Capabilities

### New Capabilities

- `workspace`: monorepo layout, workspace naming, shared TypeScript/ESLint/Prettier/Jest rules, root task commands and the `packages/ui` import boundary.
- `local-infrastructure`: the local Docker Compose stack (Postgres + pgvector, Redis, RabbitMQ), per-service database isolation and env-based configuration.
- `ci-pipeline`: the GitHub Actions quality gate (format, lint, typecheck, test) and when it runs.

### Modified Capabilities

None. `openspec/specs/` is empty.

## Impact

- New root files: `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `turbo.json`, `eslint.config.mjs`, `prettier.config.mjs`, `.gitignore`, `.nvmrc`, `.editorconfig`, `.env.example`.
- New folders: `apps/`, `services/`, `packages/`, `infra/`, `.github/workflows/`, `docs/adr/`.
- New dev dependencies (root and tooling packages only): `turbo`, `typescript`, `eslint`, `typescript-eslint`, `prettier`, `jest`, `@swc/jest`, `@swc/core`, `@types/jest`.
- Developers need Node 24 LTS, pnpm (via Corepack) and Docker.
- No runtime APIs, no data.
