# Proposal

## Why

Phase 2 adds two more Next.js apps, `apps/admin` and `apps/business` ([ADR 0015](../../../../docs/adr/0015-separate-business-and-admin-apps.md)). Both need the session handling that today lives inside `apps/web`: the gateway client, the token refresh proxy, the `HttpOnly` cookies and the open-redirect check. Copying it would mean three versions of security-sensitive code, so it moves to a shared package before the second app exists.

## What Changes

- New workspace `packages/web-session` (`@reservo/web-session`) that holds the gateway client, the outcome mapping, the refresh proxy, the cookie helpers, the role read, the forwarded IP and the `next` path check, together with their unit tests.
- The cookie prefix, the gateway URL and the list of pages that need a session become parameters. `apps/web` passes `rs`, its `GATEWAY_URL`, and `/bookings` and `/dashboard`.
- `apps/web` uses the package. Its pages, cookies, redirects and messages do not change, and people who are signed in stay signed in.
- New unit tests for the refresh proxy. Today only the end-to-end tests cover it, and nothing covers its rule that link prefetches never refresh.
- Out of scope: sign-in, sign-up and sign-out actions, which stay in `apps/web`, and any new app.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `workspace`: the workspace layout lists `packages/web-session`.

`web-session` does not change: every requirement in it holds before and after.

## Impact

- Phase 2. No service, contract, database or gateway route is touched.
- Code: new `packages/web-session`; `apps/web/src/proxy.ts`, `src/server/` and `src/lib/next-path.ts`, plus the files that import them.
- Dependencies: no new third-party package. `next` becomes a peer dependency of the new workspace.
- Docs: `docs/architecture.md` (repository tree), `README.md` (layout), ADR 0011 (where the code lives now).
