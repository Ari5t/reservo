# Tasks

## 1. Shared refresh

- [x] 1.1 Add `refreshOnce` to `packages/web-session` (D1, D2, D3) and use it in the proxy. Verify unit tests with fake timers:
  - two overlapping calls with one token make one gateway call and get the same pair;
  - a call 5 seconds later gets the same refresh token, an `expiresIn` lower by 5, and makes no gateway call;
  - a call after 10 seconds goes to the gateway;
  - two different tokens make two calls;
  - overlapping calls share a failure, and the next call goes to the gateway again.
- [x] 1.2 Add an end-to-end test in `apps/web/e2e/session.spec.ts`: with only a refresh cookie, two simultaneous requests for `/bookings` both load the page, and the stub gateway got one refresh. Verify that it fails without 1.1 and passes with it, and that the existing specs pass unchanged.
- [x] 1.3 Update the two-tab consequence in ADR 0002: how the web apps serialize refreshes, and the one-process limit. Verify `pnpm format:check` passes.

## 2. Integration checks

- [x] 2.1 Run `pnpm turbo run lint typecheck test build`, `@reservo/web` `test:integration`, `pnpm format:check` and `openspec validate --all --strict`. Verify all exit 0.
- [x] 2.2 Repeat the reproduction against the real Auth, gateway and a production build of the web app: log in, send two simultaneous requests with only the refresh cookie, then refresh with the pair that came back. Verify 5 of 5 attempts keep the session, and that presenting the first token to the gateway directly still revokes it. Record what ran in this task.

  Ran on 2026-12-23: Auth and the gateway from their built `dist`, `next start` of the fresh web build on port 3195, local Postgres, Redis and RabbitMQ. A script logged in, sent two `GET /login` requests at once with only `rs_rt`, then called `/auth/refresh` on the gateway. In 5 of 5 attempts both responses kept the same new pair and it refreshed (200). The first token sent to the gateway directly got 401, and the newest token of that family then got 401 too.

## Workflow follow-up

- Review against the specs, then archive on this branch. Add `serialize-token-refresh` to phase 2 in `openspec/roadmap.md` as done.
