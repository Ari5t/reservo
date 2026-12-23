# Tasks

## 1. Contracts

- [x] 1.1 Add the staff roles and `staffRoles`, and give `user.registered` v1 its own enum (D1). Verify unit tests: `accessClaims` accepts `admin`; `user.registered` with role `admin` still fails.
- [x] 1.2 Add `user.blocked` v1 and `user.unblocked` v1 to the registry. Verify unit tests for both `event-contracts` scenarios.
- [x] 1.3 Add `accountType` to `registerDto`, and the DTOs and responses for change-password, staff and users (D4, D6, D8). Verify unit tests: default `client`, `accountType: "admin"` names `accountType`, staff `role: "superadmin"` names `role`, `limit` bounds.

## 2. Auth: data and sessions

- [x] 2.1 Add the columns, the index and the hand-edited migration (D2). Verify integration tests: migrating a database with existing users at `0000` keeps their roles; a second superadmin row is rejected.
- [x] 2.2 Register with `accountType`, and record no event for staff roles. Verify integration tests for every "Registration" scenario.
- [x] 2.3 Add the login states and the `blocked_at` check in refresh (D4, D5). Verify integration tests for "Temporary password" and "Blocked users cannot get a session", including the race scenario with a refresh token inserted after the block.
- [x] 2.4 Add `POST /auth/change-password` (D4). Verify integration tests for every "Change password" scenario, and extend the clean-logs test so that `currentPassword` and `newPassword` never appear in logs.

## 3. Auth: staff endpoints

- [x] 3.1 Add `canManage` and `StaffGuard` (D6). Verify a unit test over every actor and target role, and an integration test for "Deactivated admin with a live access token".
- [x] 3.2 Add create, list and deactivate for staff. Verify integration tests for every remaining `staff-accounts` scenario.
- [x] 3.3 Add the user list with filters and cursor. Verify integration tests for every "List users" scenario.
- [x] 3.4 Add block and unblock with their events (D5). Verify integration tests for every "Block a user" and "Unblock a user" scenario, including two concurrent blocks giving one event.

## 4. Seed

- [x] 4.1 Add the superadmin to the seed and `SEED_SUPERADMIN_PASSWORD` to `.env.example`, the seed test and the gateway end-to-end environment. Verify the seed integration test: four users, two runs, each can log in.

## 5. Gateway and client

- [x] 5.1 Add the routes (D7), regenerate `openapi.json` and the API client, and update the role lists in the existing tests and `client.typecheck.ts`. Verify:
  - the route table test covers access and idempotency of every new route;
  - the OpenAPI and client sync tests pass.
- [x] 5.2 Add end-to-end tests against a real Auth: an admin blocks a client; a client and a moderator get `403` on `GET /admin/users`; `/auth/change-password` leaves no token in Redis.

## 6. Web

- [x] 6.1 Show the `not-allowed` message on sign-in (D9). Verify a unit test for the action and an end-to-end test for "Blocked account" with the stub gateway and axe.

## 7. Docs and checks

- [x] 7.1 Update the Auth section and endpoint table in `README.md`, and the Auth row in `docs/architecture.md` (roles, new events). Verify `pnpm format:check` passes.
- [x] 7.2 Run `pnpm turbo run lint typecheck test build`, the integration suites of `@reservo/auth`, `@reservo/gateway`, `@reservo/notifications` and `@reservo/web`, and `pnpm format:check`. Verify all exit 0.
- [x] 7.3 Manual run on the real stack through the gateway: migrate and seed, log in as the superadmin, create a moderator, change the temporary password, register an owner, block and unblock them. Record what ran in this task.

  Ran on 2026-12-23: local Postgres, RabbitMQ and Redis, the built Auth and gateway. The migration was applied to the existing database and the seed added only the superadmin. Through the gateway: the superadmin created a moderator, the temporary password got `password-change-required`, the change gave a session, and the moderator got `403` on `/admin/users`. A new owner was found by email, blocked (`account-blocked` on login, `401` on refresh), unblocked and signed in again. The moderator was then deactivated and could not log in. RabbitMQ received `user.registered`, `user.blocked` and `user.unblocked`. One test owner and one deactivated moderator stay in the local database.

## Workflow follow-up

- Review against the specs, then archive on this branch and check `admin-roles` in `openspec/roadmap.md`.
