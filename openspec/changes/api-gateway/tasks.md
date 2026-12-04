# Tasks

## 1. Shared contracts and correlation

- [x] 1.1 Move Auth request DTOs to `packages/contracts/src/auth.ts` and add `publicUser`, `tokenPair`, `accessClaims` schemas and the `JWT_ISSUER`/`JWT_AUDIENCE` constants; export them from the package index; add unit tests (strictness, role enum, tokenType `Bearer`) and verify `pnpm --filter @reservo/contracts test` passes
- [x] 1.2 Switch Auth to import DTOs, response types and claim constants from `@reservo/contracts` (delete `src/auth/dto.ts`, keep its tests by moving them to contracts); verify Auth `test` and `test:integration` pass unchanged
- [x] 1.3 Add an Auth integration test that parses real `register`, `login`, `refresh` and `me` responses with the contracts response schemas; verify it passes
- [x] 1.4 Implement `correlationFromHeaders` and `pinoHttpCorrelation` in `packages/observability` (request id rules, `traceparent` parse/continue/start, new parent id for the next hop) with unit tests for valid, missing, unsafe and over-long ids and valid/invalid/all-zero traceparents; verify `pnpm --filter @reservo/observability test` passes
- [x] 1.5 Use `pinoHttpCorrelation` in Auth's `LoggerModule`; add an integration test that `X-Request-Id: abc-123` appears as the request id in Auth's captured logs (user-auth "Request correlation" scenario); verify it passes

## 2. Gateway skeleton

- [x] 2.1 Add `ioredis`, `@readme/openapi-parser`, `openapi-typescript`, `openapi-fetch` to the pnpm catalog; turn `services/gateway` into a NestJS ESM app modelled on Auth (`nest-cli.json`, `.swcrc`, build/dev/start/test/test:integration scripts, ESM Jest); verify `pnpm --filter @reservo/gateway build` succeeds
- [x] 2.2 Implement Zod env config (`GATEWAY_PORT`, `AUTH_URL`, `REDIS_URL`, `AUTH_JWT_PUBLIC_KEY`, `GATEWAY_TRUST_PROXY`, `UPSTREAM_TIMEOUT_MS`, `RATE_LIMIT_WINDOW_SECONDS`, `RATE_LIMIT_IP_MAX`, `RATE_LIMIT_USER_MAX`, `LOG_LEVEL`) and `main.ts` that exits naming invalid variables only; add the variables to `.env.example`; unit-test that a missing `AUTH_JWT_PUBLIC_KEY` fails naming it and not printing values
- [x] 2.3 Wire `GatewayModule.forRoot({ config, routes?, logStream? })`: pino with `pinoHttpCorrelation`, redaction of `authorization`/`cookie` and no bodies, raw body parser (1 MB), `trust proxy` from config, the problem+json exception filter, and the catch-all controller; unit-test the filter (gateway errors carry `requestId` matching the response header; 5xx hides internals)

## 3. Routing and forwarding

- [x] 3.1 Define the route table type and the Auth routes (`POST /auth/register` public+idempotent, `POST /auth/login|refresh|logout` public, `GET /auth/me` any role) with summaries and contracts schemas; implement `URLPattern` matching; unit-test match, method mismatch and unknown path → 404
- [x] 3.2 Implement forwarding with `fetch`: header allowlists both ways, `x-request-id` and next-hop `traceparent` upstream, `x-forwarded-*`, raw body passthrough, `AbortSignal.timeout`, unreachable → 502, timeout → 504, upstream error mapping to problem+json (Nest shape, problem+json passthrough, 5xx scrubbed); integration-test against a `node:http` stub upstream: passthrough of status/body/query, 404 without upstream call, 502 body without upstream URL, 504, 400 with `errors` preserved, request id and trace id received upstream

## 4. Authentication and roles

- [x] 4.1 Implement token verification with `jose` and the contracts claims schema, and the access step (public / any role / role list); unit-test missing header, wrong scheme, expired, wrong issuer, wrong audience, foreign key, bad role claim → 401, role not allowed → 403, allowed → pass
- [x] 4.2 Integration-test against the stub upstream that 401 and 403 never reach the upstream and that the `Authorization` header arrives unchanged on success

## 5. Rate limiting

- [x] 5.1 Implement the Redis fixed-window limiter (one Lua script, `Retry-After` from TTL) and the IP and user steps in the pipeline order from design.md; fail open with a warning on Redis errors
- [x] 5.2 Integration-test with a Redis Testcontainer and the stub upstream: IP limit 6th request → 429 with `Retry-After` and 5 upstream hits; spoofed `X-Forwarded-For` ignored with trust proxy 0 and honoured with 1; user limit across two IPs; Redis stopped → request forwarded and warning logged

## 6. Idempotency

- [x] 6.1 Implement the idempotency step (key validation → 400, scope by user or IP, fingerprint of method+path+query+body, `SET NX` reserve, replay with `Idempotent-Replayed: true`, 409 in progress, 422 fingerprint mismatch, store `< 500` for 24 h, delete on 5xx/timeout, 503 on Redis error with a key, header ignored on non-idempotent routes); unit-test the state transitions with an in-memory store
- [x] 6.2 Integration-test with Redis and the stub upstream: replay returns identical status/body with one upstream hit; per-caller scoping; 5xx not stored; concurrent duplicate → one forwarded, one 409; non-idempotent route forwards both requests and leaves no `idem:*` key in Redis

## 7. OpenAPI and api-client

- [x] 7.1 Implement `buildOpenApi(routes)` (OpenAPI 3.1, `z.toJSONSchema` input/output, `bearerAuth`, `ProblemDetails`, `Idempotency-Key` parameter, `x-roles`), `GET /openapi.json` and the `openapi` script writing `packages/api-client/openapi.json`; unit-test that the document validates with `@readme/openapi-parser`, has one operation per route, `GET /auth/me` declares bearer security, and equals the committed file (failure message names the regenerate command)
- [x] 7.2 Build `packages/api-client`: `generate` with `openapi-typescript` (output gitignored, run before build/typecheck/test), `createApiClient({ baseUrl, getAccessToken? })` on `openapi-fetch`, exports of `paths`/`components`, `exports` field and `tsconfig.build.json` like contracts; verify `pnpm turbo run build --filter @reservo/api-client` succeeds from a clean checkout
- [x] 7.3 Test the client: a type test file with `@ts-expect-error` for an unknown path, a register body without `password`, and a non-existent response field, plus `data.role` typed as the role union, checked by `typecheck`; a runtime test with a mocked `fetch` that the token provider sets `Authorization` and problem responses come back as `error`

## 8. End-to-end and docs

- [x] 8.1 Add an `exports` entry `./testing` to `@reservo/auth` for its test harness and seed, and add `@reservo/auth` as a gateway devDependency; verify the gateway integration config can import it
- [x] 8.2 Write `gateway.e2e.int.test.ts` with real Auth (Postgres container, migrations, seed) and Redis behind the gateway with `GET /auth/me` overridden in the test route table to allow only `owner`: no token → 401; seeded client → 403; seeded owner → 200; repeated `POST /auth/register` with one `Idempotency-Key` → identical 201 bodies, second has `Idempotent-Replayed: true`, exactly one row in `users`; same key with another email → 422; plus `logs.int.test.ts` (the gateway as the only app in the process, since nestjs-pino keeps one logger per process): login, `/auth/me` and refresh at trace level leave no password or token in gateway logs; verify `pnpm --filter @reservo/gateway test:integration` passes
- [x] 8.3 Write `docs/adr/0004-api-gateway.md` (route table over prefix proxy, token checked at gateway and re-checked upstream, JWKS deferred with its trigger, fixed-window limits and fail-open, idempotency semantics and why token routes are excluded, OpenAPI from Zod) and an "API gateway" section in the root README (env, run, add a route, regenerate OpenAPI), following the repo convention of service docs in the root README; verify the README commands run as written
- [x] 8.4 Run `pnpm lint typecheck test` and `pnpm test:integration` from the root and verify all pass, including CI's affected run picking up gateway, auth, contracts, observability and api-client

## Workflow follow-up

- Run `/openspec-verify-change`, then `/openspec-archive-change` after review.
