# Design

## Context

`createSessionProxy` in `packages/web-session` calls `refreshTokens` once per request. Nothing connects two requests. Auth locks the token row, so of two concurrent refreshes the second always sees a used token and revokes the family (ADR 0002, point 3).

The browser is part of the problem: a request sent before the first response has stored its cookies still carries the old token. Sharing only calls that overlap in time would miss it.

## Goals / Non-Goals

**Goals:**

- No sign-out from ordinary parallel page loads.
- Reuse detection in Auth stays exactly as strict.

**Non-Goals:**

- Several processes serving one app. The demo runs one Next.js process per app.
- Keeping someone signed in when the gateway is down during a refresh. A failed refresh clears the cookies today, and the spec says so.

## Decisions

### D1. Share the refresh in the web server, not in Auth

A module-level `Map` in `packages/web-session` goes from the refresh token to the promise of its token pair. A request that finds an entry awaits it instead of calling the gateway. Next.js loads the proxy module once per server process, so requests see the same map.

Alternatives:

- **A grace period in Auth**, where a token used seconds ago still rotates. It covers several processes, but a stolen token would also work during it, and one family would hold two live tokens. It weakens the security rule for every client to fix one.
- **A lock in the browser** (`navigator.locks`). The refresh happens on the server during page loads, before any script runs.
- **Redis.** It would cover several processes, but it adds a dependency to the web app and puts live tokens in a shared store.

### D2. Keep a success for 10 seconds, drop a failure at once

An entry stays 10 seconds after the refresh succeeds, for requests already on their way with the old cookie. The time matches the gateway timeout of a page. An unref'd timer removes it, so the map holds only recent refreshes and never keeps the process alive.

A failed refresh is removed as soon as it settles. Requests that overlapped with it share the failure; the next one tries again.

A request served from the map gets `expiresIn` reduced by the age of the entry. Otherwise its access cookie would outlive the token.

### D3. Where it lives

A function `refreshOnce` next to `refreshTokens` in `session.ts` wraps it, and the proxy calls `refreshOnce`. `refreshTokens` stays a plain call, so its tests do not change. `refreshOnce` is not exported from the package.

## Risks / Trade-offs

- [Two processes serve one app] → The race returns between them. A `shortcut:` comment and ADR 0002 name the limit and the way out (a shared store).
- [Token pairs stay in server memory for 10 seconds] → They are never logged and pass through the same process anyway.
- [Someone with a stolen old token can get the new pair from the web server within 10 seconds of the refresh] → Accepted: the window is short, and later use still revokes the session. Calling the gateway directly has no window.
- [Sign-out during the window] → A request already on its way with the old token could set the cookies of the revoked session again. The refresh token in them no longer works; the access token works until it expires, as every access token does after sign-out.
