# Design

## Context

See `proposal.md` for the motivation. What shapes the approach:

- `src/proxy.ts`, `src/server/{session,gateway,forwarded,problem,unwrap,role}.ts` and part of `src/lib/next-path.ts` in `apps/web` are the code to share. The app-specific parts are the constants `rs_at` and `rs_rt`, `getConfig().gatewayUrl` (whose config also demands a Stripe key) and the `/bookings` and `/dashboard` prefixes.
- Auth treats a refresh token that comes back after rotation as theft and revokes the session. That is why the proxy refreshes at most once per request and never on a prefetch.
- Internal packages compile with `tsc` to ESM in `dist` and are consumed through `exports`. Next.js bundles them.
- `next/headers` and `next/navigation` depend on state inside one copy of `next`. pnpm creates a separate copy per set of resolved peers, and `apps/web` resolves `next` with the optional peer `@playwright/test`.

## Goals / Non-Goals

**Goals:**

- One implementation of the session rules, with parameters only for what differs between the three apps.
- Proof that `apps/web` behaves the same: its end-to-end specs pass without edits.

**Non-Goals:**

- Sharing sign-in, sign-up and sign-out. In `apps/web` they are tied to the booking hold and to its messages; `admin-app` will show what is really common.
- Sharing the config schema. Each app validates its own environment and passes the gateway URL in.
- Changing refresh behavior. Two page requests sent at the same moment with an expired access token can still both refresh, and Auth then revokes the session. This limit exists today and moves as it is.

## Decisions

### D1. Three entry points

| Entry                         | Holds                                                                                                                                                             | Imports from Next                 |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `@reservo/web-session`        | `sessionCookieNames`, `sessionCookies`, `REFRESH_MAX_AGE`, `refreshTokens`, `roleFromToken`, `forwardedIp`, `toOutcome`, `settle`, `safeNext`, `loginHref`, types | nothing                           |
| `@reservo/web-session/server` | `createGateway`, `unwrap`                                                                                                                                         | `next/headers`, `next/navigation` |
| `@reservo/web-session/proxy`  | `createSessionProxy`                                                                                                                                              | `next/server`                     |

The split follows what each part may import: the proxy must not pull in page-only modules, and the pure helpers stay testable without mocks. One entry point was rejected because the proxy bundle would then load `next/headers` and `next/navigation`.

Next modules are imported with their extension (`next/headers.js`), which NodeNext resolution requires because `next` has no `exports` map.

### D2. Parameters, not a config object shared by everything

```ts
sessionCookieNames(prefix: string): { access: string; refresh: string } // `rs` gives rs_at, rs_rt
sessionCookies(names, tokens, nodeEnv?)
createGateway({ cookies: names, gatewayUrl: () => string }): { callGateway, currentRole }
createSessionProxy({ cookies: names, gatewayUrl: () => string, needsSession: (pathname: string) => boolean })
```

`gatewayUrl` is a function because the environment is read on the first request, not when the module loads; a build has no `GATEWAY_URL`. `/login` stays fixed in `loginHref`: all three apps sign in there.

### D3. What stays in `apps/web`

- `src/server/session.ts`: the cookie names, `sessionCookieNames('rs')`. The proxy imports it, so it has no page-only imports.
- `src/server/gateway.ts`: `export const { callGateway, currentRole } = createGateway(...)`.
- `src/proxy.ts`: `createSessionProxy(...)` with the two path prefixes, and the `config.matcher` literal. Next.js reads the matcher statically, so it cannot come from the package.
- `src/lib/next-path.ts`: `homeFor` and `parseBookingNext`, which know about the dashboard and venue pages.

Everything else is imported from the package directly. `role.ts`, `unwrap.ts`, `problem.ts` and `forwarded.ts` are deleted without re-export files, so there is one place to look.

### D4. One copy of `next`

`next` is a peer dependency of the package and a dev dependency for its own build and tests. The package also takes the peers `apps/web` resolves `next` with as dev dependencies (`react`, `react-dom`, and `@playwright/test` if it is needed), so pnpm resolves both to the same copy. The check is that `pnpm-lock.yaml` has exactly one `next@<version>(...)` snapshot.

Passing `cookies` and `headers` in from the app was rejected: it would avoid the problem, but every app would repeat the wiring to solve something the lockfile already shows.

### D5. Tests move with the code

The unit tests of the moved modules move to the package. The proxy gets new unit tests that call it with a `NextRequest` and a stubbed `fetch`. The end-to-end specs in `apps/web/e2e` stay as they are and are the regression check.

## Risks / Trade-offs

- [Two copies of `next` make `cookies()` throw "outside a request scope"] → D4, and the end-to-end tests run against a production build.
- [A subtle change slips into the move] → No file under `apps/web/e2e` may change in this change; the new proxy tests cover the prefetch rule the end-to-end tests miss.
- [`next dev` no longer picks up edits to session code without a rebuild] → Same as for `contracts` and `api-client`; the code changes rarely.
