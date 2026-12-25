# api-gateway Specification

## Purpose

The single public HTTP entry point for every Reservo client: it authenticates callers, enforces roles and rate limits, makes POST requests safe to retry, and describes the whole public API in one OpenAPI document.

## Requirements

### Requirement: Explicit route table

The gateway SHALL forward only routes listed in its route table, each naming method, path, access rule and the upstream service, or the several services of an aggregated route. Method, path, query and body SHALL reach the upstream unchanged; except on an aggregated route, the upstream status, body and content type SHALL come back unchanged unless it is an error. A request matching no route SHALL get `404` without contacting any upstream.

#### Scenario: Auth route is forwarded

- **GIVEN** Auth is running behind the gateway
- **WHEN** a client posts a valid registration to `POST /auth/register` on the gateway
- **THEN** the response is Auth's `201` with the new user

#### Scenario: Unknown route

- **WHEN** a client calls `GET /internal/users` on the gateway
- **THEN** the response is `404` and no upstream receives a request

### Requirement: Upstream failures

If an upstream service cannot be reached the gateway SHALL return `502`, and if it does not answer within the configured timeout it SHALL return `504`; an aggregated route SHALL leave that service's part empty instead. No response SHALL expose upstream host names or stack traces.

#### Scenario: Upstream is down

- **GIVEN** the Auth upstream URL points to a port where nothing listens
- **WHEN** a client calls `POST /auth/login`
- **THEN** the response is `502` with a problem+json body that does not contain the upstream URL

### Requirement: Access token authentication

Every route that is not marked public SHALL require `Authorization: Bearer <access token>` signed by Auth, checked for signature, issuer `reservo-auth`, audience `reservo`, expiry and the `sub` and `role` claims. A missing, malformed, expired or otherwise invalid token SHALL get `401` and SHALL NOT reach the upstream.

#### Scenario: No token

- **WHEN** a client calls `GET /auth/me` without an `Authorization` header
- **THEN** the response is `401` and Auth receives no request

#### Scenario: Token signed by another key

- **WHEN** a client calls `GET /auth/me` with a well-formed token signed by a key other than Auth's
- **THEN** the response is `401`

#### Scenario: Valid token

- **GIVEN** a logged-in client
- **WHEN** they call `GET /auth/me` with their access token
- **THEN** the response is `200` with their user, and the `Authorization` header reached Auth unchanged

### Requirement: Role enforcement

A route MAY restrict access to a list of roles. A caller with a valid token whose role is not in that list SHALL get `403` and the request SHALL NOT reach the upstream.

#### Scenario: Wrong role

- **GIVEN** a route that allows only the `owner` role
- **WHEN** a logged-in `client` calls it
- **THEN** the response is `403` and the upstream receives no request

#### Scenario: Allowed role

- **GIVEN** a route that allows only the `owner` role
- **WHEN** a logged-in `owner` calls it
- **THEN** the request is forwarded and the upstream's response is returned

### Requirement: Request id

The gateway SHALL take the request id from `X-Request-Id` when it is 1–128 characters of letters, digits, `-`, `_` or `.`, and generate a new UUID otherwise. It SHALL return the id in the `X-Request-Id` response header, forward it upstream in the same header, and include it in every log line for the request.

#### Scenario: Id is generated

- **WHEN** a client calls the gateway without `X-Request-Id`
- **THEN** the response carries an `X-Request-Id` UUID, and the gateway's log lines for the request contain it

#### Scenario: Client id is kept

- **WHEN** a client sends `X-Request-Id: abc-123`
- **THEN** the response carries `X-Request-Id: abc-123` and the upstream receives the same value

#### Scenario: Unsafe id is replaced

- **WHEN** a client sends an `X-Request-Id` with a newline or longer than 128 characters
- **THEN** the gateway uses a newly generated UUID instead

### Requirement: Trace context propagation

The gateway SHALL accept a valid W3C `traceparent` header and forward a `traceparent` with the same trace id upstream; when the header is missing or invalid it SHALL start a new trace. The trace id SHALL appear in every log line for the request.

#### Scenario: Incoming trace is continued

- **WHEN** a client sends a valid `traceparent` with trace id `4bf92f3577b34da6a3ce929d0e0e4736`
- **THEN** the upstream receives a `traceparent` with that trace id, and the gateway logs contain it

#### Scenario: New trace is started

- **WHEN** a client sends no `traceparent`
- **THEN** the upstream receives a valid `traceparent` with a new non-zero trace id

### Requirement: Rate limit per client IP

Every request SHALL count against a fixed-window limit for the client IP, kept in Redis so that all gateway instances share it. Over the limit the gateway SHALL return `429` with a `Retry-After` header in seconds and SHALL NOT contact the upstream. The client IP SHALL come from `X-Forwarded-For` only when trusted proxies are configured.

#### Scenario: IP limit reached

- **GIVEN** an IP limit of 5 requests per window
- **WHEN** one IP sends a 6th request inside the window
- **THEN** the 6th response is `429` with `Retry-After`, and the upstream received 5 requests

#### Scenario: Spoofed forwarded header

- **GIVEN** no trusted proxy is configured
- **WHEN** a client over the limit sends a different `X-Forwarded-For` value
- **THEN** it is still limited by its socket address

### Requirement: Rate limit per user

Requests with a valid access token SHALL also count against a separate per-user limit keyed by the token's `sub`, so one account cannot exceed it from many IPs. Over the limit the gateway SHALL return `429` with `Retry-After`.

#### Scenario: User limit across IPs

- **GIVEN** a per-user limit of 3 requests per window and a higher IP limit
- **WHEN** one user sends 4 authenticated requests inside the window from two different client IPs
- **THEN** the 4th response is `429`

### Requirement: Rate limiter outage

If Redis is unreachable, rate limiting SHALL be skipped for that request (fail open) and the gateway SHALL log a warning, so a Redis outage does not take the whole API down.

#### Scenario: Redis down

- **GIVEN** Redis is stopped
- **WHEN** a client calls a public route without an `Idempotency-Key`
- **THEN** the request is forwarded and a warning is logged

### Requirement: Idempotent POST replay

On a POST route that supports idempotency, a request with an `Idempotency-Key` header (1–255 printable ASCII characters) SHALL be forwarded once. The response, when its status is below `500`, SHALL be stored for 24 hours and returned for every repeat with the same key, scope and body, with the header `Idempotent-Replayed: true`. Keys are scoped per user, or per client IP for anonymous callers.

#### Scenario: Repeated registration

- **WHEN** a client posts the same registration body to `POST /auth/register` twice with `Idempotency-Key: k1`
- **THEN** both responses are `201` with identical bodies, the second has `Idempotent-Replayed: true`, and exactly one user exists

#### Scenario: Keys are scoped per caller

- **GIVEN** user A completed a POST with `Idempotency-Key: k1`
- **WHEN** user B sends a POST to the same route with `Idempotency-Key: k1`
- **THEN** B's request is forwarded and not answered with A's response

#### Scenario: Server error is not stored

- **GIVEN** the first request with key `k2` got a `5xx` response
- **WHEN** the client retries with key `k2`
- **THEN** the request is forwarded again

### Requirement: Idempotency key misuse

A repeat of a stored key with a different request body SHALL get `422`. A repeat while the first request with that key is still in progress SHALL get `409`. Neither SHALL reach the upstream. An invalid key value SHALL get `400`.

#### Scenario: Same key, different body

- **GIVEN** a completed `POST /auth/register` with `Idempotency-Key: k1`
- **WHEN** the client sends `POST /auth/register` with `k1` and a different email
- **THEN** the response is `422` and no second user is created

#### Scenario: Concurrent duplicate

- **WHEN** two identical requests with the same key arrive while the upstream is still handling the first
- **THEN** one is forwarded and the other gets `409`

### Requirement: Token responses are never stored

Routes whose responses carry credentials (`/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/change-password`) SHALL NOT support idempotency: the `Idempotency-Key` header SHALL be ignored on them and their responses SHALL NOT be written to Redis. If Redis is unreachable on a route that supports idempotency and the request has a key, the gateway SHALL return `503` rather than risk a duplicate.

#### Scenario: Login with a key

- **WHEN** a client logs in twice with the same `Idempotency-Key`
- **THEN** both requests reach Auth, each returns its own token pair, and Redis holds no token

### Requirement: Problem details errors

Every error response from the gateway SHALL be `application/problem+json` (RFC 9457) with `type`, `title`, `status`, `detail` and `requestId`. Upstream error responses SHALL be converted to this format, keeping their status, message and field-level `errors`; upstream problem+json SHALL pass through with `requestId` added. `5xx` bodies SHALL NOT include internal details.

#### Scenario: Gateway error

- **WHEN** a client calls `GET /auth/me` without a token
- **THEN** the body is problem+json with `status` `401` and the same `requestId` as the `X-Request-Id` response header

#### Scenario: Upstream validation error

- **WHEN** a client registers through the gateway with a 6-character password
- **THEN** the response is `400` problem+json whose `errors` name the `password` field

### Requirement: OpenAPI document

The gateway SHALL serve one OpenAPI 3.1 document at `GET /openapi.json` (public, not rate limited by user) that lists every route in the route table with its request body, success and error responses, security requirement, allowed roles and whether it accepts `Idempotency-Key`. Request and response schemas SHALL be the same schemas the upstream service validates with.

#### Scenario: Document covers the route table

- **WHEN** a client fetches `GET /openapi.json`
- **THEN** it is a valid OpenAPI 3.1 document with an operation for every route in the table, and `GET /auth/me` declares bearer security

#### Scenario: Committed copy is current

- **WHEN** the gateway's tests run
- **THEN** they fail if the committed OpenAPI file differs from the document the gateway generates

### Requirement: Gateway configuration from environment

The gateway SHALL read its port, upstream URLs, Redis URL, Auth public key, trusted-proxy setting, upstream timeout and rate-limit numbers from environment variables, validated at startup. An invalid or missing variable SHALL stop startup with an error naming the variable but not its value.

#### Scenario: Missing public key

- **WHEN** the gateway starts without `AUTH_JWT_PUBLIC_KEY`
- **THEN** it exits with a non-zero code and an error naming `AUTH_JWT_PUBLIC_KEY`

### Requirement: Secrets never reach gateway logs

The gateway SHALL NOT log request or response bodies, the `Authorization` or `Cookie` headers, or idempotency-stored bodies.

#### Scenario: Login through the gateway

- **WHEN** a user logs in and calls `/auth/me` through the gateway with logging at debug level
- **THEN** neither the password nor the tokens appear in the gateway's captured logs

### Requirement: Idempotency key reaches the upstream

On a route that supports idempotency, the gateway SHALL forward a valid `Idempotency-Key` header to the upstream unchanged, so the upstream can enforce idempotency in its own storage too. On other routes the header SHALL NOT be forwarded.

#### Scenario: Booking receives the key

- **WHEN** a client posts to `POST /bookings` with `Idempotency-Key: k1`
- **THEN** Booking receives the request with `Idempotency-Key: k1`

#### Scenario: Non-idempotent route

- **WHEN** a client sends `Idempotency-Key: k1` on `POST /auth/login`
- **THEN** Auth receives the request without that header

### Requirement: Route-specific request headers

A route MAY name extra request headers that the gateway forwards to its upstream unchanged. No other route SHALL forward them.

#### Scenario: Webhook signature reaches Payments

- **WHEN** a request to `POST /payments/webhooks/stripe` carries `Stripe-Signature`
- **THEN** Payments receives the header and the body bytes unchanged

#### Scenario: Signature header elsewhere

- **WHEN** a request to `POST /bookings` carries `Stripe-Signature`
- **THEN** Booking receives the request without that header

### Requirement: Upstream concurrency cap

The gateway SHALL keep at most `UPSTREAM_MAX_CONCURRENCY` requests in flight to each upstream service (default 64). Further requests to that upstream SHALL wait in the gateway in arrival order and be forwarded as earlier ones finish, so a burst of clients becomes added latency rather than connection errors. The upstream timeout SHALL apply to each forwarded request from the moment it is sent.

#### Scenario: Burst above the cap

- **GIVEN** `UPSTREAM_MAX_CONCURRENCY` is 2 and an upstream answers slowly
- **WHEN** 5 requests for that upstream arrive at once
- **THEN** the upstream never sees more than 2 of them at a time, and all 5 get the upstream's answer

#### Scenario: Other upstreams are not affected

- **GIVEN** the cap is reached for Booking
- **WHEN** a request for Catalog arrives
- **THEN** it is forwarded without waiting

### Requirement: Staff routes

The gateway SHALL forward the staff routes `/admin/staff`, `/admin/staff/{id}/deactivate`, `/admin/users`, `/admin/users/{id}/block` and `/admin/users/{id}/unblock` to Auth for the roles `superadmin` and `admin` only.

#### Scenario: Admin blocks a user

- **GIVEN** a signed-in admin
- **WHEN** they call `POST /admin/users/{id}/block` on the gateway
- **THEN** the response is Auth's `200` with the blocked account

#### Scenario: Other roles

- **WHEN** a signed-in client, owner, operator or moderator calls `GET /admin/users`
- **THEN** the response is `403` and Auth receives no request

### Requirement: Venue moderation routes

The gateway SHALL forward `GET /admin/venues`, `GET /admin/venues/{id}`, `POST /admin/venues/{id}/approve` and `POST /admin/venues/{id}/reject` to Catalog for the roles `superadmin`, `admin` and `moderator`, and `POST /admin/venues/{id}/suspend` and `POST /admin/venues/{id}/restore` for `superadmin` and `admin` only. It SHALL forward `POST /venues/{id}/resubmit` to Catalog for the role `owner`.

#### Scenario: Moderator approves a venue

- **GIVEN** a signed-in moderator and a pending venue
- **WHEN** they call `POST /admin/venues/{id}/approve` on the gateway
- **THEN** the response is Catalog's `200` with the active venue

#### Scenario: Moderator suspends a venue

- **WHEN** a signed-in moderator calls `POST /admin/venues/{id}/suspend`
- **THEN** the response is `403` and Catalog receives no request

#### Scenario: Other roles

- **WHEN** a signed-in client, owner or operator calls `GET /admin/venues`
- **THEN** the response is `403` and Catalog receives no request

### Requirement: Cancellation routes

The gateway SHALL forward `POST /owner/venues/{venueId}/bookings/{bookingId}/cancel` to Booking for the role `owner` only. It SHALL forward `GET /admin/venues/{venueId}/bookings`, `POST /admin/venues/{venueId}/bookings/{bookingId}/cancel` and `POST /admin/venues/{venueId}/bookings/cancel` to Booking for the roles `superadmin` and `admin` only.

#### Scenario: Owner cancels through the gateway

- **GIVEN** a signed-in owner with a confirmed booking at their venue
- **WHEN** they call the owner cancellation route with a reason
- **THEN** the response is Booking's `200` with the cancelled booking

#### Scenario: Roles without access

- **WHEN** a moderator, owner or client calls any of the three staff routes, or an admin calls the owner route
- **THEN** the response is `403` and Booking receives no request

### Requirement: Platform statistics route

`GET /admin/stats` SHALL be an aggregated route for the roles `superadmin`, `admin` and `moderator`. The gateway SHALL send the request to Auth, Catalog, Booking and Payments at the same time and answer `200` with one object holding their answers as `users`, `venues`, `bookings` and `payments`. The request SHALL count once against the rate limits.

#### Scenario: All services answer

- **GIVEN** a signed-in moderator
- **WHEN** they call `GET /admin/stats?days=7`
- **THEN** all four services receive `days=7` and the caller's token, and the response is `200` with the four parts

#### Scenario: Other roles

- **WHEN** a client or an owner calls `GET /admin/stats`
- **THEN** the response is `403` and no service receives a request

### Requirement: Partial platform statistics

A part of the platform statistics SHALL be `null` when its service cannot be reached, fails, or does not answer within 5 seconds. When a service refuses the request with a `4xx` status, the gateway SHALL return that refusal instead of any statistics.

#### Scenario: One service is down

- **GIVEN** Payments cannot be reached
- **WHEN** an admin calls `GET /admin/stats`
- **THEN** the response is `200` with `payments` `null` and the other three parts filled

#### Scenario: One service hangs

- **GIVEN** Catalog accepts the request and never answers
- **WHEN** an admin calls `GET /admin/stats`
- **THEN** the response arrives after about 5 seconds with `venues` `null`

#### Scenario: One service refuses

- **GIVEN** a deactivated moderator with an unexpired token, whom Auth answers with `403`
- **WHEN** they call `GET /admin/stats`
- **THEN** the response is `403` problem+json and contains no statistics

### Requirement: Owner statistics route

The gateway SHALL forward `GET /owner/stats` to Booking for the role `owner` only.

#### Scenario: Owner reads their statistics

- **WHEN** a signed-in owner calls `GET /owner/stats?days=90`
- **THEN** the response is Booking's `200` with their venues

#### Scenario: Staff

- **WHEN** an admin calls `GET /owner/stats`
- **THEN** the response is `403` and Booking receives no request

### Requirement: Embedding routes

The gateway SHALL forward `GET /venues/{venueId}/embed` to Catalog as a public route and `PUT /venues/{venueId}/embed` to Catalog for the role `owner` only.

#### Scenario: Anonymous read

- **WHEN** a client without a token calls `GET /venues/{venueId}/embed`
- **THEN** the response is Catalog's answer

#### Scenario: Change by another role

- **WHEN** a client or an admin calls `PUT /venues/{venueId}/embed`
- **THEN** the response is `403` and Catalog receives no request
