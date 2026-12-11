# Proposal

## Why

Phase 1 (booking core). Auth is done, but clients would have to call it directly, and every future service (catalog, booking, payments) would repeat token checks, rate limits and error handling. The architecture puts one API Gateway (BFF) in front of all services: it is the single entry point for the web app, the dashboard, the AI agent and the MCP server, with the same permissions as the user. It has to exist before Catalog and Booking get public routes, and the typed API client generated from its OpenAPI document is what `apps/web` will use.

## What Changes

- **New `services/gateway` (NestJS, no database).** Forwards an explicit route table to upstream services. Today it routes `/auth/*` to Auth. Adding Catalog, Booking or Payments means adding route entries and an upstream URL, not new gateway code.
- **Authentication and roles.** Validates the Auth access token (EdDSA, issuer `reservo-auth`, audience `reservo`) with the public key. Every route declares itself public or lists the roles it allows. A missing or invalid token gets `401`, a wrong role gets `403`, and neither reaches the upstream service.
- **Request correlation.** Accepts or generates `X-Request-Id`, accepts or starts a W3C `traceparent`, returns the request id, forwards both upstream and writes both into every log line. Auth logs the same request id, so one request can be followed across services.
- **Rate limiting in Redis.** A fixed-window limit per client IP on every route, and a second per-user limit on authenticated requests. Over the limit: `429` with `Retry-After`.
- **Idempotency for POST.** An optional `Idempotency-Key` header on POST routes. The first completed response is stored in Redis for 24 hours and replayed for repeats with the same key, so the upstream runs once. Same key with a different body → `422`. Same key while the first request is still running → `409`. Token-issuing routes (`/auth/login`, `/auth/refresh`, `/auth/logout`) do not store responses, so tokens are never written to Redis.
- **One error format.** Every error the gateway returns, including errors passed back from upstream services, is `application/problem+json` (RFC 9457) with the request id.
- **One OpenAPI 3.1 document** built from the route table and the Zod schemas in `packages/contracts`, served at `GET /openapi.json` and committed to `packages/api-client/openapi.json`. A test fails if the committed file is stale.
- **`packages/api-client`** becomes a real package: TypeScript types generated from the committed document and a small typed `fetch` client.
- **Auth DTO schemas move to `packages/contracts`** (request and response), so Auth validates and the gateway documents with the same schema objects. Auth behaviour does not change.

Out of scope: separate limits for AI endpoints (phase 2), a JWKS endpoint (the public key comes from env, as Auth's ADR 0002 allows until key rotation is needed), CORS, a stricter limit on login attempts, a gateway container in `docker-compose.yml` (no service runs in compose yet).

## Capabilities

### New Capabilities

- `api-gateway`: the public HTTP entry point: route table and forwarding, authentication and role checks, request correlation, rate limits, POST idempotency, problem+json errors and the OpenAPI document.
- `api-client`: the typed client package generated from the gateway's OpenAPI document.

### Modified Capabilities

- `user-auth`: Auth uses the incoming `X-Request-Id` as its log request id, so logs from the gateway and Auth share one id.

## Impact

- **Services:** new `services/gateway`; `services/auth` (DTO import path, request id in logs).
- **Packages:** `packages/contracts` (auth DTO and response schemas, access-token claim names), `packages/api-client` (generated client), `packages/observability` (shared request-id and traceparent helper for pino-http, used by gateway and Auth).
- **Infra:** the gateway needs Redis (already in compose). New env: `GATEWAY_PORT`, `AUTH_URL`, `REDIS_URL`, `GATEWAY_TRUST_PROXY`, rate-limit numbers; the gateway reads the existing `AUTH_JWT_PUBLIC_KEY`. `.env.example` gains them.
- **Dependencies:** `ioredis` (gateway), `@readme/openapi-parser` (gateway, dev, validates the document), `openapi-typescript` (dev) and `openapi-fetch` (api-client). `jose`, `nestjs-pino`, `zod` are already in the catalog.
- **CI:** gateway end-to-end tests run under the existing `test:integration` step (Testcontainers: Redis and Auth's Postgres).
- **Docs:** ADR for the gateway's routing, idempotency and OpenAPI approach.
