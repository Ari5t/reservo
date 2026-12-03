# Reservo

A microservice platform for booking time-slot services, starting with sports courts. The architecture and every decision behind it are in [docs/architecture.md](docs/architecture.md); short decision records live in [docs/adr](docs/adr).

The repository is at the bootstrap stage: every app, service and package exists as an empty shell with shared tooling, local infrastructure and CI. Business logic arrives one OpenSpec change at a time.

## Prerequisites

- Node.js 24 (see `.nvmrc`)
- pnpm through Corepack: `corepack enable` (the version is pinned in `package.json`)
- Docker with Compose v2

## Setup

```bash
corepack enable
pnpm install
cp .env.example .env
pnpm infra:up
```

`.env` is gitignored. The values in `.env.example` are for a local stack only.

## Commands

Run from the repository root.

| Command             | What it does                                                |
| ------------------- | ----------------------------------------------------------- |
| `pnpm lint`         | ESLint in every workspace                                   |
| `pnpm typecheck`    | `tsc` in every workspace                                    |
| `pnpm test`         | Jest in every workspace                                     |
| `pnpm build`        | Builds workspaces that define a build (none yet)            |
| `pnpm format`       | Formats the repository with Prettier                        |
| `pnpm format:check` | Fails on unformatted files                                  |
| `pnpm infra:up`     | Starts Postgres, Redis and RabbitMQ and waits until healthy |
| `pnpm infra:down`   | Stops the stack, keeps data                                 |
| `pnpm infra:reset`  | Stops the stack and deletes its volumes                     |

To run a task in one workspace: `pnpm --filter @reservo/booking test`.

## Local infrastructure

`pnpm infra:up` starts:

- PostgreSQL 16 with pgvector on `127.0.0.1:5432`. Each service with a database (`auth`, `catalog`, `booking`, `payments`, `notifications`, `reviews`, `ai`) gets its own database and login role, and a role cannot connect to another service's database.
- Redis on `127.0.0.1:6379`.
- RabbitMQ on `127.0.0.1:5672`, management UI at <http://localhost:15672>.

The database init script runs only on an empty volume. After changing `infra/postgres/init/`, run `pnpm infra:reset && pnpm infra:up`. To check isolation by hand: `sh infra/scripts/check-db-isolation.sh`.

## Layout

```text
apps/web               Next.js app (shell)
services/*             NestJS services (shells)
packages/ui            Solune UI, published as solune-ui
packages/*             contracts, messaging, observability, api-client, mcp-server (shells)
packages/tsconfig      shared TypeScript presets
packages/eslint-config shared ESLint config, including the solune-ui import boundary
packages/jest-config   shared Jest preset (SWC)
infra/                 Docker Compose stack and scripts
openspec/              specs and changes
```

## Workflow

All work goes through OpenSpec: propose a change, apply it, verify it, archive it. One change per branch. CI runs format, lint, typecheck and tests on every pull request (affected workspaces only) and on `main`, plus a smoke test of the local stack.
