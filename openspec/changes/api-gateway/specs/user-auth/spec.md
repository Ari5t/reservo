# Spec Delta

## ADDED Requirements

### Requirement: Request correlation

Auth SHALL use an incoming `X-Request-Id` (1–128 characters of letters, digits, `-`, `_` or `.`) as the request id in its logs and generate a UUID otherwise, and SHALL log the trace id from a valid incoming `traceparent`, so a request can be followed from the gateway into Auth.

#### Scenario: Gateway request id in Auth logs

- **WHEN** Auth receives `GET /auth/me` with `X-Request-Id: abc-123`
- **THEN** Auth's log lines for that request carry `abc-123` as the request id
