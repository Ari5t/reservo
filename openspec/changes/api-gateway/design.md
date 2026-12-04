# Design

## Context

See proposal.md for why. The current state that shapes the design:

- `services/gateway` and `packages/api-client` are placeholders (one constant and one test each). `packages/observability` is a placeholder too.
- Auth (NestJS 12, ESM, Jest in native ESM mode) signs EdDSA access tokens. `TokenService.verifyAccessToken` checks issuer `reservo-auth`, audience `reservo` and the `sub` and `role` claims. Its own `BearerAuthGuard` protects `GET /auth/me`. Auth logs through `nestjs-pino` with the default request id generator and redacts credentials (`REDACT_PATHS`).
- Auth's request schemas live in `services/auth/src/auth/dto.ts` and are strict Zod objects. Its error bodies are Nest's default `{ statusCode, message, errors? }`.
- Redis 8 runs in compose with a password. RabbitMQ is not needed by the gateway.
- Node 24, Zod 4 (`z.toJSONSchema` built in), `jose` and `nestjs-pino` are already in the pnpm catalog. Global `fetch` and `URLPattern` are available in Node 24.
- CI runs `test:integration` for affected workspaces with Testcontainers.

## Goals / Non-Goals

**Goals:**

- One linear, readable request pipeline that a new route plugs into with a table entry.
- The gateway owns the public contract (paths, roles, OpenAPI, error format). Services keep owning their own validation and authorization.
- Nothing secret is persisted in Redis or logged.

**Non-Goals:**

- Response aggregation across several services. There is only one upstream today; aggregation arrives with the first screen that needs it.
- OpenTelemetry SDK and span export. This change only propagates `traceparent` and logs the trace id; `packages/observability` gets OTel in its own change.
- Request body validation in the gateway. The upstream validates with the same schema, and doing it twice adds a second place to get it wrong.

## Decisions

### 1. A route table and one forwarding pipeline, not one controller per route

`src/routes.ts` is a typed array. Each entry has: method, path pattern (`URLPattern` syntax, so `/bookings/:id` works later), upstream name, `access: 'public' | UserRole[]`, `idempotent: boolean`, `summary`, request schema, and response schemas by status. A single catch-all Nest controller (`@All('*path')`) hands every request to `GatewayPipeline`, which runs these steps in order:

1. match the route, or `404`;
2. IP rate limit;
3. authenticate (if not public) → `401`;
4. authorize the role → `403`;
5. user rate limit;
6. idempotency (lookup, or reserve then store);
7. forward with `fetch` and an `AbortSignal.timeout`.

The IP limit runs before authentication, so floods of bad tokens are throttled too.

- **Why:** the table is the single source for routing, access rules, idempotency and the OpenAPI document. With one controller per route, each route's access rules and schemas would be written twice, once in decorators and once in docs.
- **Rejected:**
  - `http-proxy-middleware` with path prefixes: it forwards everything under a prefix, so a new internal upstream endpoint would become public by accident, and it gives no per-route metadata.
  - `@nestjs/swagger` with decorated controllers: it needs class DTOs alongside the Zod schemas.

**Headers.** Forwarding uses allowlists in both directions.

- To upstream: `content-type`, `accept`, `accept-language`, `authorization`, `x-request-id`, `traceparent`, plus `x-forwarded-for` and `x-forwarded-proto` set by the gateway.
- Back to the client: `content-type`, `location`, `cache-control`, `etag`, `retry-after`.

Hop-by-hop headers and anything else are dropped.

**Body.** Nest's JSON body parser is turned off for the gateway. `express.raw({ type: '*/*', limit: '1mb' })` keeps the body as bytes, which are forwarded unchanged and hashed for the idempotency fingerprint. The upstream parses JSON once, in one place.

### 2. Authentication: gateway checks, upstream re-checks

The gateway verifies the token with `jose` and the `AUTH_JWT_PUBLIC_KEY` already in `.env`. The original `Authorization` header is forwarded unchanged. The gateway does not add identity headers such as `X-User-Id`: upstreams verify the token themselves (Auth already does). A service reachable without going through the gateway therefore still trusts nothing it did not verify.

The issuer and audience constants and an `accessClaims` Zod schema (`sub`: string, `role`: `userRole`) move to `packages/contracts`. Both Auth's `TokenService` and the gateway use them, so the two cannot drift. Verification code itself stays in each service: it is three lines of `jwtVerify`, and `contracts` stays free of `jose`.

- **JWKS deferred:** ADR 0002 says a JWKS endpoint "arrives with the gateway". It is not needed while there is one key and one verifier process. The env key is the simplest thing that works, and the ADR for this change records the deferral and its trigger: the first key rotation without downtime.

### 3. Request id and trace context in `packages/observability`

The package exports one helper: `correlationFromHeaders(headers) → { requestId, traceId, traceparent }`. It also exports `pinoHttpCorrelation()`, the `genReqId` and `customProps` options for `nestjs-pino`.

- The request id rules are in the spec.
- Trace: a valid incoming `traceparent` keeps its trace id and flags; otherwise random ids are generated. The gateway forwards a `traceparent` with a new parent id for its hop.

Auth adopts the same options, which is the whole of its `user-auth` delta. When the OTel SDK arrives, it replaces the trace part of this helper. Callers do not change.

- **Rejected:** putting the helper inside the gateway. Auth needs the same rules, and the architecture already names `packages/observability` as the home for logging concerns.

### 4. Rate limiting: fixed window in Redis via one Lua script

The key is `rl:{ip|user}:{id}:{windowStart}`. One `EVAL` runs `INCR` and `EXPIRE` only when the key is new, and returns the count and the TTL. When the count exceeds the limit, the response is `429` with `Retry-After` set to the TTL. Defaults: 300 requests per minute per IP, 120 per minute per user, all from env.

The IP comes from Express `req.ip` with `trust proxy` set from `GATEWAY_TRUST_PROXY`: the number of trusted hops, default `0`, so `X-Forwarded-For` is ignored locally. Caddy in the demo deploy sets `1`.

On a Redis error the limiter fails open and logs a warning (see spec).

- **Redis client:** `ioredis`, because BullMQ (used later by the AI service) is built on it, so the repo ends up with one Redis client library.
- **Rejected:**
  - Sliding-window or token-bucket algorithms: smoother at window edges, but more Redis work and code, with no requirement for that precision.
  - `@nestjs/throttler`: its Redis storage is a third-party package, and its route-decorator model does not fit the route table.

### 5. Idempotency: reserve, forward, store

The key is `idem:{scope}:{Idempotency-Key}`, where scope is `user:{sub}` or `ip:{ip}`. The fingerprint is SHA-256 of method, path with query, and body bytes.

1. `SET key {state: 'in-progress', fingerprint} NX EX <upstream timeout + 30 s>`.
2. If the key already exists:
   - in progress → `409`;
   - different fingerprint → `422`;
   - completed → replay the stored status, the allowlisted headers and the body, adding `Idempotent-Replayed: true`.
3. After forwarding:
   - status `< 500` → overwrite with `{state: 'completed', fingerprint, status, headers, body(base64)}` and `EX 86400`;
   - `5xx`, timeout or connection error → `DEL`, so a retry runs again.

The route table marks `/auth/register` as idempotent. Login, refresh and logout are not, so token pairs never reach Redis. With a Redis error and a key present, the gateway returns `503` rather than forwarding without protection.

Including the path in the fingerprint instead of in the key means reusing one key on two different routes is a `422`, not a silent second operation. That matches Stripe's semantics.

- **Rejected:**
  - Storing `5xx` responses as Stripe does: a transient upstream failure would then be replayed for 24 hours.
  - Making the key required: the architecture only requires it for `POST /bookings`. Booking can enforce it, and the gateway contract can make it required per route later with one more field.

### 6. Errors: one exception filter, upstream errors translated

A global filter turns every gateway error into RFC 9457 problem+json:

- `type: 'about:blank'`;
- `title`: the HTTP reason phrase;
- `status` and `detail`;
- `requestId`;
- `errors` when present.

No project URLs are used for `type` while the public domain is undecided (an open item in architecture.md).

Upstream responses with status ≥ 400:

- `application/problem+json` passes through with `requestId` added;
- Nest-style JSON `{ statusCode, message, errors }` is mapped, keeping `errors`;
- anything else becomes a generic problem for that status;
- upstream `5xx` details are dropped and the `detail` is generic.

Translating at the edge keeps services unchanged. A shared Nest filter for all services was considered, but it adds a package for one consumer today.

### 7. OpenAPI from the route table with Zod 4's built-in JSON Schema

`buildOpenApi(routes)` (about 100 lines) emits OpenAPI 3.1, whose schema dialect is JSON Schema 2020-12, which is what `z.toJSONSchema` produces.

- Request bodies use `io: 'input'` and responses use `io: 'output'`.
- Shared parts: a `bearerAuth` security scheme, a `ProblemDetails` component, an `Idempotency-Key` header parameter on idempotent routes, and `x-roles` on restricted routes.
- `GET /openapi.json` serves it, and `pnpm --filter @reservo/gateway openapi` writes `packages/api-client/openapi.json`, pretty-printed with a trailing newline so diffs stay readable.
- A unit test compares the generated document with that file and, on mismatch, prints the command to run. The document is validated with `@readme/openapi-parser` in the same test.

Auth request DTOs and the `publicUser` and `tokenPair` response schemas move to `packages/contracts/src/auth.ts`. Auth derives its `PublicUser` and `TokenPair` types from them, and an Auth integration test parses real responses with the response schemas, so the document cannot claim a shape Auth does not return.

- **Rejected:**
  - `@asteasolutions/zod-to-openapi`: Zod 4 covers the conversion natively.
  - Fetching each service's own document at startup and merging: services do not expose one, and the gateway can only route what is in its table anyway.

### 8. `packages/api-client`: generated types plus `openapi-fetch`

- `generate` runs `openapi-typescript openapi.json -o src/schema.gen.ts`. The output is gitignored, and `build`, `typecheck` and `test` run `generate` first.
- The package exports `createApiClient({ baseUrl, getAccessToken? })`, built on `openapi-fetch`'s `createClient`, with a middleware that adds `Authorization` when the provider returns a token. It also exports the `paths` and `components` types.
- `openapi-fetch` is about 6 kB with no dependencies and is typed directly by the `openapi-typescript` output.
- Refresh handling (one refresh in flight, per ADR 0002) belongs to `apps/web` and stays out of this package.

### 9. Tests

- **Unit (Jest):**
  - route matching;
  - access decisions;
  - correlation parsing;
  - problem mapping;
  - idempotency state transitions, against a fake store interface used only in tests;
  - the OpenAPI drift test.
- **Integration (`test:integration`):**
  - Redis via Testcontainers' `GenericContainer` with the compose image.
  - A tiny `node:http` stub upstream that counts requests, used for 502/504, role-restricted routes, concurrency (`409`), `5xx` not stored, rate limits and fail-open with Redis stopped.
- **E2E, the "done when" checks (`gateway.e2e.int.test.ts`):** real Auth in-process through a new `@reservo/auth/testing` export (its existing harness: Postgres container, migrations, seed), plus the gateway with its route table overridden so that `GET /auth/me` allows only `owner`. Checks:
  - no token → `401`;
  - client → `403`, seeded owner → `200`;
  - repeated `POST /auth/register` with one key → identical `201` responses and exactly one row in `users`;
  - gateway logs hold no secrets: in a separate file (`logs.int.test.ts`) with a stub upstream, because nestjs-pino keeps one logger per process and the first app started owns it.
  - Importing another service's test harness is test-only coupling. It is used because it reuses the real migrations and seed instead of duplicating them.

## Risks / Trade-offs

- **[Fixed window allows up to 2× the limit across a window boundary]** → acceptable for abuse protection. Documented in the ADR; can switch to a sliding window behind the same interface.
- **[Fail-open limiter: no rate limiting while Redis is down]** → logged as a warning so it is visible. Idempotent POSTs fail closed (`503`), so the dangerous case is still covered.
- **[Gateway crash between reserve and store leaves an in-progress key until its TTL; a retry after that may run the operation twice]** → the TTL is bounded (timeout + 30 s). For bookings the real guarantee is Booking's own `idempotency_key UNIQUE` column (architecture.md). The gateway layer only saves the round trip.
- **[Register responses (email, id) sit in Redis for 24 h]** → Redis is password-protected and bound to localhost. No credentials are stored, because token routes are not idempotent.
- **[Public key in two services' env; manual rotation must update both]** → noted in the ADR with JWKS as the follow-up.
- **[Gateway e2e depends on Auth's test harness]** → if it becomes painful, switch to starting Auth's built `dist/main.js` as a child process; the test assertions stay the same.

## Migration Plan

New service with no data. Auth changes are backward compatible: DTOs move but validation is identical, and the request id only changes in logs.

- Roll out: add the new env vars to `.env` from `.env.example`, `pnpm --filter @reservo/gateway dev`.
- Roll back: revert the change. Nothing persistent depends on the gateway, and Redis keys expire within 24 hours.
