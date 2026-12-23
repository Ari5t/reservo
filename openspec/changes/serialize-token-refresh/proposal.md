# Proposal

## Why

When the access token has expired and two pages load at the same moment (two tabs restored, a double click), both requests present the same refresh token. Auth accepts the first and treats the second as theft, so it revokes the whole session and the person is signed out everywhere in that browser. Reproduced on 2026-12-23 against the real Auth, gateway and a production build of `apps/web`: 5 of 5 attempts lost the session, and the token pair of the request that won was revoked too.

ADR 0002 already says that the web app must serialize refreshes; that was never built. The code now sits in one shared package, so fixing it before `admin-app` and `business-app` fixes it for all three apps.

## What Changes

- Requests that present the same refresh token to one web server at the same time, or within 10 seconds of a successful refresh, share one refresh call and get the same token pair.
- Failed refreshes are not remembered: the next request tries again, as today.
- Auth does not change. A refresh token still works once, and reuse still revokes the session.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-session`: a new requirement that simultaneous requests share one refresh.

## Impact

- Phase 2. No service, contract, database or gateway route is touched.
- Code: `packages/web-session` (`session.ts`, `proxy.ts` and their tests); one new end-to-end test in `apps/web`.
- Docs: the consequence in ADR 0002 about two tabs.
- Depends on `web-session-package`, which creates the package.
