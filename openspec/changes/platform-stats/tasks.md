# Tasks

## 1. Contracts

- [x] 1.1 Add the `days` query schema and the schemas of the four staff parts, the aggregated answer with nullable parts, and the owner answer (D2, D3, D4, D6). Verify unit tests: `days` missing gives 30, `7`, `30` and `90` parse to numbers, `365`, `0` and an unknown parameter fail naming the field.

## 2. Services

- [x] 2.1 Auth: `GET /admin/stats`, with `StaffGuard` taking the roles from the route (D5). Verify integration tests for both scenarios of "Account statistics", an owner (`403`), no token (`401`), and that a moderator still gets `403` from every other `/admin/*` endpoint.
- [x] 2.2 Catalog: `GET /admin/stats`. Verify integration tests for "Venues by status" with every status present and absent, "Unsupported period", and an owner (`403`).
- [x] 2.3 Booking: `GET /admin/stats`. Verify integration tests for "Default period", "Bookings by status", "Unsupported period", an owner (`403`), and an answer while Catalog is stopped.
- [x] 2.4 Booking: `CatalogClient.ownedVenues` and `GET /owner/stats` (D6). Verify integration tests for every scenario of "Owner statistics" and "Access to owner statistics", a venue with bookings in two currencies, an archived venue, and an owner without venues.
- [x] 2.5 Payments: `GET /admin/stats`. Verify integration tests for both scenarios of "Payment statistics", the row without an amount left by a booking that ended early, a payment older than the period, and an owner (`403`).

## 3. Gateway

- [x] 3.1 Let a route name several upstreams and combine their answers (D4). Verify integration tests for every scenario of "Platform statistics route" and "Partial platform statistics", a part with a body that is not JSON, and that one request counts once against the user limit. Shorten the part timeout in the test of the hanging service rather than waiting 5 seconds.
- [x] 3.2 Add the two routes and regenerate the OpenAPI document and `packages/api-client`. Verify tests for both scenarios of "Owner statistics route", every role on both routes, that existing `/admin/*` routes keep their upstream, and that the committed-copy check passes.

## 4. Apps

- [x] 4.1 Admin: the `/stats` page and its link (D7). Extend the stub gateway. Verify end-to-end tests for every scenario of "Platform statistics page" and "Moderator opens Statistics", an unknown `days` value, a lost session returning to `/stats?days=7` after sign-in, and axe checks with full data and with a missing part.
- [x] 4.2 Business: the `/stats` page and its link (D7). Extend the stub gateway. Verify end-to-end tests for every scenario of "Owner statistics page", a venue with two currencies, a lost session, and an axe check.

## 5. Docs

- [x] 5.1 Write ADR 0019 (live queries instead of an analytics service, partial answers, owner revenue from Booking and the full-refund assumption) and update `docs/architecture.md`. Verify `pnpm format:check` passes.

## 6. Integration checks

- [x] 6.1 Run `pnpm turbo run lint typecheck test`, then `pnpm turbo run build`, `test:integration` for the changed services and both apps, `pnpm format:check` and `openspec validate --all --strict`. Verify all exit 0. Run the build after the type checks, not together with them: both write `.next`.
- [x] 6.2 On the real local stack, compare `GET /admin/stats` and `GET /owner/stats` of the seed owner with counts taken by SQL from each database, then stop Payments and check that only its part is `null`. Read only; create no accounts beyond a throwaway admin if none is available, and record in this task what ran and what was left behind.

  Ran on 2026-12-25: Auth, Catalog, Booking, Payments and the gateway from the fresh build against the running Docker infrastructure, after checking there were no unpublished outbox rows, queued messages or expired holds. Signed in as the seed superadmin and owner. For 7, 30 and 90 days every part of `GET /admin/stats` and all three venues of `GET /owner/stats` matched counts taken by SQL. With Payments stopped the answer was 200 with only `payments` `null`, and the gateway logged it. No account was created. Left behind: 4 revoked refresh tokens from the two runs and the gateway's rate-limit keys in Redis. The five processes were stopped; the containers keep running.

## Workflow follow-up

- Review against the specs, then archive on this branch and check `platform-stats` in `openspec/roadmap.md`.
