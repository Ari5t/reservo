# api-client Specification

## Purpose

A typed TypeScript client for the gateway's public API, generated from its OpenAPI document, so apps call the API with compile-time checked paths, bodies and responses instead of hand-written fetch code.

## Requirements

### Requirement: Types generated from the OpenAPI document

`@reservo/api-client` SHALL generate its TypeScript types from the gateway's committed OpenAPI document during its build, and SHALL build without a running gateway or any other service.

#### Scenario: Clean build

- **GIVEN** a fresh clone with dependencies installed
- **WHEN** `pnpm turbo run build --filter @reservo/api-client` runs
- **THEN** it succeeds and emits ESM JavaScript and type declarations

### Requirement: Typed requests and responses

The package SHALL export a client factory taking a base URL and an optional access-token provider. Calls SHALL be typed by path and method: an unknown path, a wrong body shape or reading a field the response does not have SHALL be a type error, and error responses SHALL be typed as problem details.

#### Scenario: Wrong body is a type error

- **WHEN** code calls `POST /auth/register` with a body missing `password`
- **THEN** `tsc` reports an error

#### Scenario: Typed success response

- **WHEN** code reads `data.role` from a successful `GET /auth/me` call
- **THEN** it type-checks as the union of the three roles

### Requirement: Client stays in sync with the gateway

A change to the gateway's routes or schemas SHALL NOT be mergeable unless the committed OpenAPI document is regenerated, so the client never describes an API the gateway does not serve.

#### Scenario: Stale document

- **GIVEN** a route's response schema changed in `packages/contracts`
- **WHEN** CI runs without the regenerated OpenAPI document
- **THEN** the gateway's tests fail and name the command that regenerates it
