## MODIFIED Requirements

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

## ADDED Requirements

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
