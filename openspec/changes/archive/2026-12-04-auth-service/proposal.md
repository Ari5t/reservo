# Proposal

## Why

Every phase 1 flow needs a known user with a role. Booking needs a client, the dashboard needs an owner, and the support queue needs an operator. Auth is also the first service that writes state and publishes an event, so it is the right place to build the outbox and the event contracts that Booking, Payments and Notifications will reuse.

**Phase:** 1 (Booking core).
**Services touched:** `auth`, implemented for real. No other service changes. Shared packages: `packages/messaging` (outbox writer and relay), `packages/contracts` (event schemas), and `packages/jest-config` and `packages/tsconfig` (NestJS and integration-test support).

## What Changes

- `services/auth` becomes a NestJS service with its own Postgres database (`auth`, already created by the local stack), a Drizzle schema and SQL migrations.
- HTTP endpoints: `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` and `GET /auth/me`.
- Passwords are hashed with argon2id. Access tokens are short-lived signed JWTs carrying the user id and role. Refresh tokens are opaque, rotate on every use and are stored only as hashes. Reusing an already-rotated refresh token revokes that whole token family.
- Roles are `client`, `owner` and `operator`. Public registration always creates a `client`. Owners and operators come from the seed for now; an admin flow arrives in a later change.
- Registration writes the user row and a `user.registered` event to the outbox in one transaction.
- `packages/messaging` gets the generic outbox: a table definition each service includes in its own migrations, a transactional writer, and a relay that claims batches with `FOR UPDATE SKIP LOCKED` and publishes them to a RabbitMQ topic exchange.
- `packages/contracts` gets the event envelope and the `user.registered` v1 schema (Zod).
- A local-development seed creates one user per role, with passwords read from env.
- Tooling: a `test:integration` task (Jest with Testcontainers) that runs locally and in CI, and decorator support for NestJS in the shared TypeScript and Jest presets.
- ADRs on the token design and on the outbox relay.

**Out of scope:** OAuth and social login, email verification, password reset, an admin role-management API, JWT validation in the gateway (the `api-gateway` change), login rate limiting (done at the gateway), a JWKS endpoint, and Docker images for services.

## Capabilities

### New Capabilities

- `user-auth`: registration, login, token refresh with rotation and reuse detection, logout, the current-user endpoint, roles, credential storage, and the rule that secrets never reach logs.
- `event-outbox`: transactional event recording, plus at-least-once relay of recorded events to the message bus.
- `event-contracts`: the shared event envelope and versioned event payload schemas, validated on both the producer and the consumer side.

### Modified Capabilities

- `workspace`: removes "Shells contain no business logic", which only described the bootstrap change; adds `pnpm test:integration` to the root commands.
- `ci-pipeline`: the quality gate also runs integration tests.

## Impact

- **Code:** `services/auth` (new NestJS app, Drizzle schema and migrations, seed); `packages/messaging` and `packages/contracts` (first real code); the `packages/jest-config` and `packages/tsconfig` presets; `turbo.json`; root `package.json`; `.github/workflows/ci.yml`.
- **Data:** new tables `users`, `refresh_tokens` and `outbox` in the `auth` database.
- **Messaging:** the topic exchange `reservo.events` on RabbitMQ, routing key `user.registered`.
- **Config:** new variables in `.env.example`: database and RabbitMQ URLs, the JWT signing key pair, token lifetimes and seed passwords. All secrets come only from env.
- **Dependencies:** NestJS 12, drizzle-orm and drizzle-kit, pg, @node-rs/argon2, jose, amqplib, zod, nestjs-pino, testcontainers, supertest.
- **CI:** longer runs on PRs that touch `auth`, `messaging` or `contracts`, because the integration tests start containers.
