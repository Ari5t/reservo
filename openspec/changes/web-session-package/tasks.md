# Tasks

## 1. Package

- [x] 1.1 Create `packages/web-session` on the pattern of `packages/contracts`, with the three entry points of D1 and the dependencies of D4. Verify that `pnpm install` leaves exactly one `next@<version>(...)` snapshot in `pnpm-lock.yaml` and that `pnpm ls -r --depth -1` lists `@reservo/web-session`.
- [x] 1.2 Move the helpers of the main entry point with their unit tests, and give the cookie helpers their names parameter (D2). Verify the moved tests pass, plus one that two prefixes give different cookie names.
- [x] 1.3 Add `createGateway` and `unwrap` to the `server` entry point. Verify unit tests with `next/headers` mocked: the call carries the token from the named access cookie and the visitor's IP; without a cookie it carries no `Authorization`; `currentRole` reads the named cookie; the moved `unwrap` tests pass.
- [x] 1.4 Add `createSessionProxy` to the `proxy` entry point. Verify unit tests:
  - a missing access cookie with a refresh cookie refreshes once, and both the page request and the browser get the new pair;
  - a refused refresh clears both cookies, and redirects to `/login?next=...` only on a page that needs a session;
  - a prefetch never calls the gateway, and is not redirected when a refresh cookie is present;
  - a request with an access cookie does not refresh;
  - a signed-out visitor is redirected with path and query in `next`, and passes through on a public page.

## 2. Web app

- [x] 2.1 Switch `apps/web` to the package as D3 describes: update every import, delete the moved files and their tests, and keep the tests of `homeFor`, `parseBookingNext` and the auth actions. Verify `lint`, `typecheck` and `test` of `@reservo/web` pass and no moved helper is still defined in `apps/web/src`.
- [x] 2.2 Run `pnpm --filter @reservo/web test:integration`. Verify all end-to-end tests pass and `git diff main -- apps/web/e2e` is empty.
- [x] 2.3 Add the package to the repository tree in `docs/architecture.md` and to the layout in `README.md`, and note the new location of the code in ADR 0011. Verify `pnpm format:check` passes and the paths named there exist.

## 3. Integration checks

- [x] 3.1 Run `pnpm turbo run lint typecheck test build`, `pnpm format:check` and `openspec validate --all --strict`. Verify all exit 0.
- [x] 3.2 Run the web app against the real local stack: sign in, delete the `rs_at` cookie, open `/bookings`, sign out. Verify the page loads with a new cookie pair and that signing out clears both. Record what ran in this task.
  - Ran 2026-12-23: auth, catalog, booking, gateway (`GATEWAY_TRUST_PROXY=1`) and `next start` from fresh builds against the Docker stack, driven by a throwaway Playwright script as `client@reservo.local`. After deleting `rs_at`, `/bookings` answered 200 with the client's bookings and a new pair (both cookies changed, HttpOnly, Secure, Lax). Sign out went to `/` with no session cookies; the signed-out refresh token then led to `/login`.

## Workflow follow-up

- Review against the specs, then archive on this branch and check `web-session-package` in `openspec/roadmap.md`.
