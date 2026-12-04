# Design

## Context

`services/auth`, `packages/messaging` and `packages/contracts` are shells from `bootstrap-monorepo`. The local stack already creates the `auth` database and role, with connect access revoked from other roles. The toolchain is Node 24, TypeScript 6.0 (strict, `NodeNext`, ESM workspaces), Jest with SWC and pnpm 12, which blocks dependency install scripts. See proposal.md for motivation and the specs for behavior.

Two decisions come from the user: public registration creates only `client` users, and this change builds the outbox relay as well as the writer.

## Goals / Non-Goals

**Goals:**

- One tested end-to-end path: register, login, refresh, reuse rejected, plus an event on the bus.
- `packages/messaging` and `packages/contracts` shaped so that Booking and Payments can reuse them without changes.

**Non-Goals:**

- No gateway integration. Auth listens on its own port; the `api-gateway` change will proxy it and verify JWTs with the public key.
- No inbox and no consumers. Nothing consumes `user.registered` yet. The inbox arrives with the first consumer (Notifications).
- No container image for the service.

## Decisions

### D1. NestJS 12 on Express, Zod for validation

Express is Nest's default adapter, and supertest works with it directly. Request DTOs are Zod schemas (`.strict()`, so unknown fields return 400), applied through a small `ZodValidationPipe`. Using Zod here, as `packages/contracts` does, gives one validation style across the repo.
_Alternatives:_ Fastify is faster, but that doesn't matter at this scale. `class-validator` would add a second validation style and reflection-heavy DTOs.

### D2. Decorators in the shared presets

- `@reservo/tsconfig` gets `nest.json`, which extends `node.json` and adds `experimentalDecorators` and `emitDecoratorMetadata`.
- `@reservo/jest-config` turns on SWC's legacy decorators and `decoratorMetadata` for every workspace. Both are inert without decorators.
- Build and dev use the Nest CLI with the SWC builder (`nest build -b swc`, `nest start -b swc --watch`).
- `tsc` remains the typecheck task.

`tsx` and esbuild are ruled out because they don't emit decorator metadata, and Nest's dependency injection needs it.

### D3. Persistence: Drizzle + node-postgres

- `pg.Pool` with `drizzle-orm/node-postgres`.
- The schema lives in `services/auth/src/db/schema.ts`. drizzle-kit generates SQL migrations into `services/auth/drizzle/`, and they are committed and reviewed.
- `db:migrate` applies them with Drizzle's migrator, connected as the `auth` role, which owns its database (no superuser needed). Migrations don't run automatically at startup, so a bad migration can't take the service down on boot.

Tables:

- `users`
  - `id uuid` primary key, default `gen_random_uuid()`
  - `email text`, with a unique index on `lower(email)`; emails are also normalized in code
  - `password_hash text`
  - `role user_role`, a Postgres enum with `client`, `owner`, `operator`
  - `created_at timestamptz`
- `refresh_tokens`
  - `id uuid`, `user_id` (foreign key), `family_id uuid`
  - `token_hash bytea`, unique
  - `expires_at`, `created_at`
  - `used_at` (set on rotation), `revoked_at`
  - index on `family_id`
- `outbox`: the table definition comes from `@reservo/messaging` (D7). It is re-exported from the auth schema so drizzle-kit includes it in auth's migrations.

_Alternative:_ the `postgres` (postgres.js) driver. We don't take it: node-postgres is what Testcontainers examples and the Drizzle docs use, and both drivers work with Drizzle.

### D4. Passwords: `@node-rs/argon2`

- argon2id with the OWASP baseline: memory 19 MiB, 2 iterations, parallelism 1.
- `@node-rs/argon2` ships prebuilt binaries as optional platform packages, so it needs no install script, which pnpm 12 would block. The `argon2` npm package needs a build step.
- For an unknown email, login still verifies against a fixed dummy hash, so both failure paths take about the same time.

### D5. Tokens

**Access token.** A JWT signed with EdDSA (Ed25519) through `jose`, with these claims:

- `sub` (user id), `role`
- `iss` = `reservo-auth`, `aud` = `reservo`
- `iat`, `exp`, and a random `jti`

The default lifetime is `AUTH_ACCESS_TOKEN_TTL=900` seconds. The keys come from `AUTH_JWT_PRIVATE_KEY` and `AUTH_JWT_PUBLIC_KEY` (PEM). Asymmetric signing lets the gateway and other services verify tokens without holding a secret that could mint them.
_Alternative:_ HS256 with a shared secret. We don't take it: every verifier could then forge tokens.

**Refresh token.** An opaque value: base64url of 32 random bytes. The database stores `sha256(token)`, which is enough for a high-entropy random value; argon2 is for low-entropy passwords. The default lifetime is `AUTH_REFRESH_TOKEN_TTL=2592000` (30 days).

Refresh runs in one transaction, with `SELECT … FOR UPDATE` on the token row:

| Token state                      | Outcome                                                                      |
| -------------------------------- | ---------------------------------------------------------------------------- |
| Not found                        | 401                                                                          |
| `used_at` or `revoked_at` is set | Revoke every token in the family (`revoked_at = now()`), commit, 401         |
| Expired                          | 401                                                                          |
| Valid                            | Set `used_at`, insert a new token with the same `family_id`, return the pair |

The row lock serializes two concurrent refreshes of the same token, so the second one sees `used_at` and is treated as reuse. This is the intended, conservative behavior.

Login starts a new family. Logout revokes the presented token's family and returns 204, whatever the token's state.

Recorded in ADR 0002.

### D6. Contracts package

`@reservo/contracts` exports:

- `eventEnvelope(type, version, dataSchema)`: builds a strict Zod schema with `eventId`, `type`, `version`, `occurredAt` and `data`.
- `userRegisteredV1` and its inferred type `UserRegisteredV1`.
- `events`: a registry mapping `type@version` to its schema, which the outbox writer uses to validate.

It depends only on `zod`. Sharing Zod schemas is what the architecture doc calls the contract test level.

### D7. Outbox in `@reservo/messaging`

**Table.** `outbox` has these columns:

- `id uuid` (the event id)
- `type text`, `version int`, `payload jsonb` (the full envelope)
- `occurred_at timestamptz`
- a `seq bigserial` column for ordering
- `published_at timestamptz` (null until published)
- `attempts int`, `last_error text`

A partial index on `(seq) WHERE published_at IS NULL` serves the relay query.

**Writer.** `recordEvent(tx, event)` validates the event against the contracts registry, then inserts it inside the caller's Drizzle transaction. An invalid event throws, which rolls back the caller's transaction.

**Relay.** `OutboxRelay` runs one cycle like this:

1. Begin a transaction.
2. `SELECT … WHERE published_at IS NULL ORDER BY seq LIMIT $batch FOR UPDATE SKIP LOCKED`.
3. Publish each row to the durable topic exchange `reservo.events` on an amqplib confirm channel, with routing key = `type`, `messageId` = `id`, `persistent: true` and `contentType: application/json`.
4. Wait for broker confirms.
5. Set `published_at`, then commit.

A publish error rolls back, increments `attempts` in a separate statement, records `last_error` (no payload) and retries after a backoff.

- The relay polls every second by default, and immediately again while batches come back full.
- It runs inside the auth process as a Nest provider that starts on bootstrap and stops on shutdown (`enableShutdownHooks`).
- On a lost RabbitMQ connection it reconnects with capped exponential backoff and never crashes the HTTP server.

Delivery is at-least-once: a crash after the broker confirms but before the commit republishes the batch, so consumers deduplicate by `messageId` (the future inbox).

Recorded in ADR 0003.

_Alternatives:_

- Postgres `LISTEN/NOTIFY` to wake the relay: a possible later optimization, but polling is simpler and enough.
- Debezium or other change-data capture: too heavy for this project.
- `rabbitmq-client`: we use amqplib because it is the most widely used client and has confirm channels.

### D8. Configuration and logging

- **Env loading.** `src/config.ts` parses `process.env` with a Zod schema at startup. On failure it prints the issue paths (variable names) only, never the values, and exits with code 1.
- **Env file.** Scripts load the root `.env` with Node's built-in `--env-file-if-exists=../../.env`, so there is no dotenv dependency.
- **New variables in `.env.example`:**
  - `AUTH_PORT`, `AUTH_DATABASE_URL`, `RABBITMQ_URL`
  - `AUTH_JWT_PRIVATE_KEY`, `AUTH_JWT_PUBLIC_KEY`: empty. `pnpm --filter @reservo/auth keys:generate` prints a fresh dev key pair to paste into `.env`. No private key is committed.
  - `AUTH_ACCESS_TOKEN_TTL`, `AUTH_REFRESH_TOKEN_TTL`
  - `SEED_CLIENT_PASSWORD`, `SEED_OWNER_PASSWORD`, `SEED_OPERATOR_PASSWORD`
- **Logging.** `nestjs-pino` with `pino-http`.
  - Request bodies are never logged.
  - `redact` removes `req.headers.authorization`, `req.headers.cookie`, `*.password`, `*.passwordHash`, `*.accessToken`, `*.refreshToken` and `*.token`.
  - Error responses use fixed messages.
  - An integration test captures log output for the whole flow and asserts that no secret appears in it (user-auth spec).

### D9. Seed

`pnpm --filter @reservo/auth db:seed` creates `client@reservo.local`, `owner@reservo.local` and `operator@reservo.local`.

- It goes through an internal `UsersService.create(email, password, role)`, the same path as registration, so it also records `user.registered` events.
- It skips users that already exist, so running it twice is safe.
- Public `register` calls the same method with `role` fixed to `client`.

### D10. Tests

**Unit** (`pnpm test`, no Docker):

- the rotation and reuse decision logic, as a pure function of the token state
- the env schema
- the Zod DTOs
- the contract schemas, in `packages/contracts`
- the relay's batch logic with fake ports

**Integration** (`pnpm test:integration`):

- *.int.test.ts files, run with a separate preset `@reservo/jest-config/integration`, `testTimeout` 120 s, run in band.
- `pgvector/pgvector:0.8.7-pg16` (the same image as the local stack) and `rabbitmq:4.4.1-management-alpine` through `@testcontainers/postgresql` and `@testcontainers/rabbitmq`.
- Setup creates the `auth` role and database the way the init script does, runs the migrations, and boots the Nest app on a random port.

Integration cases:

- `auth`: the full flow (register, login, refresh, reuse rejected and the family revoked); an independent second family; logout; expired tokens, using a short TTL set in env; `/auth/me`; atomicity (a forced outbox failure leaves no user row); the logs stay clean; the seed is idempotent.
- `messaging`: an event reaches a bound queue with the right `messageId`; two relays don't double-claim; publishing resumes after a broker restart; publish order.

The unit preset ignores `.int.test.ts` files, and a new Turborepo task `test:integration` is added to `turbo.json`, the root scripts and the CI `quality` job (affected-only on PRs).

## Risks / Trade-offs

- [NestJS ESM support is still uneven in parts of the ecosystem] → `services/auth` stays `"type": "module"` as the convention says. If a Nest package breaks under ESM during apply, the fallback is CommonJS output for this one service, recorded in ADR 0002. That doesn't change any spec.
- [Integration tests make CI slower] → they are affected-only, and Testcontainers reuses pulled images. The images are pinned to the local stack's tags.
- [The relay runs inside the API process, so a relay bug can affect latency] → it uses a separate DB pool connection and catches every error. It can move into its own process later, because it is already a self-contained provider.
- [A concurrent double refresh from one client (two browser tabs) triggers reuse detection and logs the user out] → accepted for security. The web app should serialize refreshes, and this is noted for the frontend change.
- [The email in the `user.registered` payload is personal data on the bus] → it is needed by Notifications, the payload contract is strict, and RabbitMQ is local-only.
- [pnpm 12 might block a new dependency's install script] → each dependency was checked: `@node-rs/argon2` and `@swc/core` use platform packages. Any new prompt during apply is decided explicitly in `allowBuilds`, never by blanket approval.

## Migration Plan

New tables in an empty `auth` database, applied with `pnpm --filter @reservo/auth db:migrate`. Rollback before release: drop and recreate the local `auth` database (`pnpm infra:reset`). Nothing is deployed yet.
