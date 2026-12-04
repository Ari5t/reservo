# ADR 0004: API gateway routing, idempotency and OpenAPI

- Status: accepted
- Date: 2026-12-04
- Change: `openspec/changes/api-gateway`

## Context

Every client (web, dashboard, AI agent, MCP server) reaches the services through one gateway with the user's own permissions. The gateway owns the public contract: which paths exist, who may call them, how errors look, and the OpenAPI document the typed client is generated from. Services keep their own validation and authorization.

## Decision

1. **An explicit route table, not a prefix proxy.**
   - `services/gateway/src/routes.ts` lists every public route: method, path, upstream, access rule, idempotency and Zod schemas.
   - One catch-all controller runs a fixed pipeline: match → IP limit → token → role → user limit → idempotency → forward with `fetch`.
   - Headers are allowlisted in both directions. Bodies are forwarded as raw bytes.
   - A prefix proxy would publish any new internal endpoint by accident, and would give the OpenAPI document nothing to describe.
2. **Token checked at the gateway, re-checked upstream.**
   - The gateway verifies the EdDSA access token with `AUTH_JWT_PUBLIC_KEY`, using the issuer, audience and claims schema from `packages/contracts`.
   - It forwards the original `Authorization` header and adds no identity headers, so a service reached without the gateway still trusts nothing it did not verify itself.
   - **JWKS is deferred:** one key and one env value are enough until the first key rotation that must not log everyone out. At that point Auth publishes a JWKS with key ids and both verifiers fetch it.
3. **Fixed-window rate limits in Redis, failing open.**
   - One Lua script increments the counter for a window and sets its expiry. The limits are per client IP on every request and per user on authenticated ones.
   - A fixed window can let up to twice the limit through around a window boundary, which is acceptable for abuse protection.
   - If Redis is down, limiting is skipped with a warning, so a cache outage does not take the API down.
   - `X-Forwarded-For` is trusted only for `GATEWAY_TRUST_PROXY` hops.
4. **Idempotency: reserve, forward, store.**
   - `SET NX` reserves `idem:{user|ip scope}:{sha256(key)}` with the request fingerprint (method, path and query, body bytes).
   - A repeat while the first request is in progress gets `409`; a different fingerprint gets `422`; a completed key is replayed with `Idempotent-Replayed: true`.
   - Responses below `500` are kept for 24 hours. A `5xx` or upstream failure deletes the key so a retry runs again.
   - With Redis down and a key present, the gateway answers `503` rather than risk a duplicate.
   - Routes that return credentials (login, refresh, logout) are not idempotent, so tokens are never written to Redis.
   - The gateway layer saves the round trip. For bookings, the real guarantee stays in Booking's own unique `idempotency_key`.
5. **One error format.**
   - Gateway errors and upstream errors leave the gateway as RFC 9457 problem+json with `requestId`. Nest-style `{ message, errors }` bodies are mapped; problem+json passes through.
   - `5xx` details are never exposed. `type` is `about:blank` until the public domain is decided.
6. **OpenAPI from Zod.**
   - The document is built from the route table with Zod 4's `z.toJSONSchema` (OpenAPI 3.1 uses JSON Schema 2020-12), so request and response schemas are the same objects Auth validates with.
   - It is served at `/openapi.json` and committed to `packages/api-client/openapi.json`. A test fails when the committed copy is stale.
   - `@nestjs/swagger` would need class DTOs next to the Zod schemas.
7. **Request correlation in `packages/observability`.** The gateway and Auth share one pino-http helper:
   - a safe incoming `X-Request-Id` is kept, otherwise a UUID is generated;
   - a valid W3C `traceparent` is continued, otherwise a new trace is started;
   - every log line carries `traceId`.

   The OpenTelemetry SDK replaces the trace part later without changing callers.

## Consequences

- Adding Catalog, Booking or Payments means route entries and an upstream URL, plus `pnpm --filter @reservo/gateway openapi`.
- **Two configs to rotate:** the public key lives in two services' env until JWKS arrives.
- **Tests:** nestjs-pino keeps one pino-http instance per process, and the first app started owns it. Tests that assert on logs start a single Nest app per file. In production each process runs one app, so this does not apply there.
- **A crash between reserve and store:** the key stays in progress until its TTL (upstream timeout + 30 s). After that a retry may run the operation again.
