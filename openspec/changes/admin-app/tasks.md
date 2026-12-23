# Tasks

## 1. API and session package

- [x] 1.1 Add the `id` filter to `adminUserListQuery` and to `listUsers` in Auth, and regenerate `packages/api-client/openapi.json` (D6). Verify with contract tests (valid and malformed id) and Auth integration tests for the three new scenarios of `user-blocking`: an owner, a staff id, a malformed id. The gateway's OpenAPI test passes.
- [x] 1.2 Give the `forbidden` outcome its problem type (D2). Verify unit tests with a typed body, without a body and with a non-string `type`.
- [x] 1.3 Add `startSession` and `endSession` to `createGateway` (D1). Verify unit tests: both cookies are set with their options; ending a session calls logout and deletes both cookies; the cookies go also when the gateway is unreachable; without a refresh cookie the gateway is not called.
- [ ] 1.4 Use them in `apps/web` and note the move in ADR 0011. Verify `lint`, `typecheck`, `test` and `test:integration` of `@reservo/web` pass with no change under `apps/web/e2e`.

## 2. App shell

- [x] 2.1 Create the `apps/admin` workspace: scripts, configs, layout, i18n, `not-found`, `error`, configuration with `GATEWAY_URL` and `WEB_URL`, headers of D9, `ADMIN_PORT` and `WEB_URL` in `.env.example`. Verify `pnpm install --frozen-lockfile` passes, the lockfile has exactly one `next@<version>(...)` snapshot without a manual edit (D8), a unit test covers the configuration, and `pnpm --filter @reservo/admin build` succeeds.
- [x] 2.2 Add the stub gateway and Playwright setup (D10). Verify an end-to-end test that a missing `WEB_URL` stops the app at start and one that a page response forbids framing.
- [x] 2.3 Add `src/lib/permissions.ts` (D5). Verify a unit test over every role and status, and every pair of roles, against the ADR 0017 table.

## 3. Sign-in

- [x] 3.1 Add the session wiring (`ra` prefix, proxy), `/login`, sign-out, the console layout, the navigation and the forbidden page (D4). Verify end-to-end tests for every scenario of "Staff sign-in", "Failed sign-in", "Staff only", "Separate session" and "Pages by role", with an axe check of `/login` and both variants of the forbidden page. For "Signed in to both apps", check that signing out leaves `rs_` cookies set by the test alone.
- [x] 3.2 Add the temporary password step (D3). Verify end-to-end tests for both scenarios of "Change the temporary password", that neither password is in the URL, a cookie or the server's response, and an axe check of the step.

## 4. Venues

- [x] 4.1 Add `/venues` with the status filter and paging, and make `/` redirect to it. Verify end-to-end tests for the scenarios of "Moderation queue and venue list", a second page, and an axe check.
- [x] 4.2 Add `/venues/[venueId]`. Verify end-to-end tests for the scenarios of "Venue review" except the owner link, an unknown id answering `404`, a venue name with HTML shown as text, and an axe check.
- [x] 4.3 Add the four decisions with their reason dialogs. Verify end-to-end tests for the scenarios of "Moderation decisions", suspend and restore by an admin, the "Gateway down" scenario, a full reject by keyboard alone, and an axe check of the open dialog.

## 5. Users and staff

- [x] 5.1 Add `/users` with search, role filter, paging, block and unblock, and the owner link from a venue. Verify end-to-end tests for the scenarios of "Users screen", "From a venue to its owner" and "Deactivated while working", with an axe check of the page and the open confirmation.
- [x] 5.2 Add `/staff` with the list, the new account form and deactivation. Verify end-to-end tests for the scenarios of "Staff screen", a password that the gateway refuses, and an axe check.
- [x] 5.3 Write `apps/admin/README.md` (run, environment, pages by role, tests), update the diagram, layout and run steps in the root `README.md`, and note in ADR 0015 that the admin app exists and what it shares. Verify `pnpm format:check` passes and the documented commands work.

## 6. Integration checks

- [x] 6.1 Run `pnpm turbo run lint typecheck test build`, `test:integration` for `@reservo/auth`, `@reservo/gateway`, `@reservo/web` and `@reservo/admin`, `pnpm format:check` and `openspec validate --all --strict`. Verify all exit 0. Ran on 2026-12-23: all exit 0. `lint typecheck test build` 73 of 73 tasks; integration: auth 64, gateway 51, admin 58, web 79 tests passed; format and `openspec validate` (24 of 24) passed. An existing `apps/web/e2e/dashboard.spec.ts` axe check (`document-title`) is flaky: it failed one web run here and also fails without this change.
- [x] 6.2 Run the admin app on the real local stack: the superadmin creates a moderator; the moderator signs in with the temporary password, changes it and approves a pending venue, which then appears on the public site; the superadmin opens that venue's owner, blocks and unblocks them, and restores the venue. Use throwaway accounts and a throwaway venue. Record what ran in this task. Ran on 2026-12-23 with auth, catalog, gateway (`GATEWAY_TRUST_PROXY=1`), web and admin on the local stack, driven by a throwaway Playwright script: an owner and a venue were created through the gateway; the superadmin created a moderator, who changed the temporary password and approved the venue; it appeared on the public site; the superadmin opened the owner from the venue, blocked them (the venue was suspended), unblocked them and restored the venue. Left behind in the local databases: the owner `tmp-owner-3fca6460@example.com`, the venue `Tmp Court 3fca6460` (suspended again, so not public) and the deactivated moderator `tmp-moderator-3fca6460@example.com`.

## Workflow follow-up

- Review against the specs, then archive on this branch and check `admin-app` in `openspec/roadmap.md`.
