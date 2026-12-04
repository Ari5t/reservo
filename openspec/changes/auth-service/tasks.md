# Tasks

## 1. Tooling for NestJS and integration tests

- [x] 1.1 Add `nest.json` to `@reservo/tsconfig` (extends `node.json`, adds `experimentalDecorators` and `emitDecoratorMetadata`); verify a decorated class with constructor injection typechecks in a scratch file
- [x] 1.2 Turn on SWC legacy decorators and `decoratorMetadata` in the `@reservo/jest-config` preset, make the unit preset ignore `*.int.test.ts`, and add the `@reservo/jest-config/integration` export (`testMatch` `*.int.test.ts`, `testTimeout` 120 s); extend the preset's own tests to cover all three, and verify `pnpm test` still passes in every workspace
- [x] 1.3 Add the `test:integration` task to `turbo.json`, the `test:integration` root script and the dev dependencies to the pnpm catalog (Testcontainers, supertest, NestJS, Drizzle, pg, amqplib, zod, jose, @node-rs/argon2, nestjs-pino); verify `pnpm install` succeeds with no unapproved build scripts, and that `pnpm test:integration` exits 0 while no workspace defines the task yet

## 2. Event contracts (`packages/contracts`)

- [x] 2.1 Implement `eventEnvelope()`, `userRegisteredV1` with its inferred type, and the `events` registry; replace the placeholder; verify with unit tests for the event-contracts scenarios (missing `eventId`, valid event, unknown role, extra `passwordHash` field)

## 3. Outbox writer (`packages/messaging`)

- [x] 3.1 Add the Drizzle `outbox` table definition (columns, `seq`, the partial index) and export it; verify that drizzle-kit generates the expected SQL from a scratch schema that imports it
- [x] 3.2 Implement `recordEvent(tx, event)` with contract validation; verify with a unit test that an invalid event throws before any insert, and with an integration test (Postgres container) that a rolled-back transaction leaves no outbox row and a committed one leaves exactly one

## 4. Outbox relay (`packages/messaging`)

- [x] 4.1 Implement `OutboxRelay`: a claim batch with `FOR UPDATE SKIP LOCKED` ordered by `seq`, publishing on a confirm channel to `reservo.events` (routing key, `messageId`, persistent), `published_at` set after confirms, attempts and `last_error` on failure, polling with backoff, start/stop; verify the batch and retry logic with unit tests against fake DB and channel ports
- [x] 4.2 Add relay integration tests (Postgres and RabbitMQ containers): an event reaches a bound queue with the right `messageId` and body; two relays claim disjoint rows; events published while RabbitMQ is stopped arrive after it restarts; one relay preserves order. Verify with `pnpm --filter @reservo/messaging test:integration`

## 5. Auth service foundation (`services/auth`)

- [x] 5.1 Turn the shell into a NestJS 12 app (Express, `nest.json` preset, Nest CLI with the SWC builder, `dev`/`build`/`start` scripts using `--env-file-if-exists=../../.env`, graceful shutdown); verify with an `AppModule` boot test and `pnpm --filter @reservo/auth build`
- [x] 5.2 Add the Zod env schema in `src/config.ts` (names only in errors, exit 1) and the new variables in `.env.example` (JWT keys left empty); verify with unit tests for a missing `AUTH_JWT_PRIVATE_KEY` and an invalid TTL, and check that no value is printed
- [x] 5.3 Add `keys:generate`, which prints a fresh Ed25519 PEM key pair; verify the output loads with `jose` and signs and verifies a token
- [x] 5.4 Add the Drizzle schema (`users` with the `lower(email)` unique index and the `user_role` enum, `refresh_tokens`, and the re-exported `outbox`), generate the first migration into `services/auth/drizzle/`, and add `db:generate` and `db:migrate`; verify `pnpm infra:up && pnpm --filter @reservo/auth db:migrate` succeeds as the `auth` role, and that a second run is a no-op
- [x] 5.5 Add the shared integration-test harness: Postgres and RabbitMQ containers, the `auth` role and database created like the init script, migrations, the app on a random port, and generated keys; verify with a smoke `*.int.test.ts` that boots the app and gets a 404 on an unknown route

## 6. Auth endpoints

- [x] 6.1 Add `ZodValidationPipe` and the strict DTOs for register, login, refresh and logout; verify with unit tests: short password, invalid email and an unknown `role` field all return 400 and name the field
- [x] 6.2 Implement `PasswordService` (argon2id with the OWASP parameters, a dummy-hash verify for unknown users) and `UsersService.create` (normalized email, 409 on duplicate, user and `user.registered` written in one transaction through `recordEvent`); verify with unit tests for hashing and normalization
- [x] 6.3 Implement `POST /auth/register` and `POST /auth/login` (identical 401 for an unknown email and a wrong password); verify with integration tests for 201 with `role` `client`, 409 on a case-insensitive duplicate, 200 with the token pair, and identical 401 bodies
- [x] 6.4 Implement `TokenService`: EdDSA access JWTs (`sub`, `role`, `iss`, `aud`, `exp`, `jti`), opaque refresh tokens stored as SHA-256, and the rotation and reuse decision as a pure function; verify with unit tests for every row of the D5 state table and for verifying an access token with only the public key
- [x] 6.5 Implement `POST /auth/refresh` (row lock, rotation, family revocation on reuse) and `POST /auth/logout` (family revoke, always 204); verify with integration tests for the done-when flow (register, login, refresh, reused old token gets 401, and the newer token gets 401 too), an untouched second family, refresh after logout gets 401, and an expired refresh token gets 401 (short TTL)
- [x] 6.6 Implement `GET /auth/me` with a bearer guard; verify with integration tests for 200 with an owner's or client's own data, 401 without a header, 401 with a malformed token and 401 with an expired access token
- [x] 6.7 Add the atomicity integration test: force `recordEvent` to fail during registration, then assert a 500 response and no user row, and assert that a normal registration leaves one user row and one `user.registered` outbox row that the relay then publishes

## 7. Security hygiene and seed

- [x] 7.1 Configure `nestjs-pino` (no bodies, the `redact` paths from D8, fixed error messages) and wire the relay provider into the app lifecycle; verify with an integration test that runs register, login, refresh, me and logout at debug level, captures the logs, and asserts that no password, token or private key appears
- [x] 7.2 Add `db:seed` (three role users with env passwords, through `UsersService.create`, skipping existing users); verify with an integration test that two runs leave exactly three seed users and each can log in
- [x] 7.3 Add a database check to the integration suite: after the full flow, no `users` or `refresh_tokens` column contains the plaintext password or refresh token

## 8. CI and docs

- [x] 8.1 Add `pnpm turbo run test:integration` to the CI `quality` job (`--affected` on PRs, all workspaces on `main`); verify that `pnpm turbo run test:integration --affected --dry=json` lists only `@reservo/auth` and `@reservo/messaging` for this branch
- [x] 8.2 Write `docs/adr/0002-auth-tokens.md` (EdDSA access JWT, opaque rotating refresh tokens, family-wide reuse detection, the argon2id parameters, the ESM fallback note) and `docs/adr/0003-outbox-relay.md` (in-process polling relay, `SKIP LOCKED`, at-least-once delivery, ordering limits); update the README with the auth commands (`keys:generate`, `db:migrate`, `db:seed`, `dev`) and `pnpm test:integration`; verify every README command runs as written

## 9. Integration check

- [x] 9.1 From a fresh clone, run `pnpm install --frozen-lockfile`, then `pnpm lint`, `pnpm typecheck`, `pnpm test` (with Docker stopped), then `pnpm test:integration` and `pnpm format:check`; all must exit 0. Then run the service locally against `pnpm infra:up`: register, log in, refresh and call `/auth/me` with curl, and see the `user.registered` message in the RabbitMQ management UI

## Workflow follow-up

- Open a PR from `auth-service`, let CI pass, then verify and archive the change.
