# ADR 0011: Web app data and session: the Next.js server as the only gateway client

- Status: accepted
- Date: 2026-12-17
- Change: `openspec/changes/web-booking-flow`

## Context

The architecture document plans TanStack Query, React Hook Form and a generated API client in the browser. The booking journey has two small forms and pages whose state fits in a URL. The gateway has no CORS, and a browser that held the tokens would expose them to every script on the page.

## Decision

1. **The Next.js server is the only gateway client.** Server components and server actions call the gateway through `src/server/gateway.ts` (`@reservo/api-client`, the visitor's token, a 10 s timeout, the visitor's IP in `X-Forwarded-For`). The browser never sees the gateway origin or a token. The gateway runs with `GATEWAY_TRUST_PROXY=1` so its per-IP rate limit counts visitors, not the web server; that makes the gateway trust a spoofable header from anyone who reaches it directly, so it must stay off the public network. The web server forwards the last `X-Forwarded-For` hop; `next start` keeps a client-sent header unchanged, so in production the web app sits behind a proxy (Caddy) that sets the header itself.
2. **Tokens live in `HttpOnly`, `SameSite=Lax` cookies** (`rs_at`, `rs_rt`; `Secure` in production). `proxy.ts` refreshes a missing access token once per page request with the refresh token and hands the new pair to the page and the browser. A refused refresh clears both cookies. Link prefetches skip the refresh, because two racing refreshes with a rotating token would revoke the session. Server actions never throw for a missing session: they redirect to sign-in.
3. **URL-driven pages instead of TanStack Query and React Hook Form.** Search, venue and My bookings render on the server from the query string (`category`, `cursors`, `service`, `court`, `date`, `slot`); controls only replace the URL. The two forms (sign in, sign up) are server actions. Polling (booking status, payment preparation) is `router.refresh()` on a timer. Both libraries remain the answer if a screen ever needs client-side caching or a large form.
4. **Stripe is tested by hand.** End-to-end tests run against a stub gateway with Stripe.js blocked and assert the page up to the Payment Element. Paying needs the developer's own test keys, so the card step is a documented manual run (`apps/web/README.md`). The app refuses any key that does not start with `pk_test_` when it starts.

## Update: shared package (change `web-session-package`)

The gateway client, the refresh proxy, the cookie helpers, the role read, the forwarded IP and the `next` path check now live in `packages/web-session` (`@reservo/web-session`), so the admin and business apps reuse them. `apps/web` keeps the wiring: `src/server/gateway.ts`, `src/server/session.ts` (cookie prefix `rs`) and `src/proxy.ts` (the pages that need a session). The decisions above do not change.

## Consequences

- No client-side data layer: every navigation is a server render. Fine for a demo catalog; the `cursors` trail grows with each "Load more".
- The stub gateway can drift from the real one. Its answers are typed by the generated OpenAPI types, so a contract change breaks the build, and the manual full-stack run covers the rest.
- The web server is a hop that every request passes through; rate limiting still works per visitor because of `X-Forwarded-For`.

Starting and ending a session moved there too (change `admin-app`): `createGateway` returns `startSession` and `endSession`, which set the cookies after a sign-in and revoke the refresh token and clear them at sign-out. Each app keeps its own forms, messages and landing rules.
