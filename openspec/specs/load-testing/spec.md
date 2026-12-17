# load-testing Specification

## Purpose

Proves the booking core under real concurrency: 500 simultaneous attempts on one slot through the gateway give exactly one booking, and slot search latency is measured, locally and in CI on demand.

## Requirements

### Requirement: Concurrent booking gate

The load test SHALL send 500 booking attempts for the same free slot through the gateway at the same moment, each from a different client account with its own `Idempotency-Key`. The run SHALL pass only if exactly one attempt gets `201` with status `held` and every other attempt gets `409` with problem type `slot-unavailable`. Any other status, a timeout or a transport error SHALL fail the run.

#### Scenario: Exactly one booking wins

- **GIVEN** a running stack with a slot that is free in Catalog
- **WHEN** 500 clients try to book that slot at once
- **THEN** exactly 1 attempt returns `201` and 499 return `409 slot-unavailable`
- **AND** the run exits with code 0

#### Scenario: Unexpected responses fail the run

- **WHEN** any attempt returns a status other than `201` or `409`, or two attempts return `201`
- **THEN** the run exits with a non-zero code and the summary shows how many attempts got each status

### Requirement: Slot search latency

The load test SHALL measure the latency of slot search (`GET /venues/:venueId/availability` through the gateway) under steady load and report its p95. The run SHALL fail if every slot-search request does not return `200`. The p95 threshold SHALL be fixed in the script after the first recorded run.

#### Scenario: Slot search is measured

- **WHEN** the slot-search scenario runs
- **THEN** the summary reports p95 latency of slot search, and the run fails if any request did not return `200` or p95 is above the fixed threshold

### Requirement: Repeatable runs

A run SHALL prepare its own data and leave the stack as it found it, apart from load-test accounts that later runs reuse. It SHALL pick a slot that is free at the start of the run and SHALL cancel the winning hold at the end, so consecutive runs on one stack do not interfere. A run SHALL NOT need gateway code changes; raised rate limits for the run SHALL come from environment variables.

#### Scenario: Two runs in a row

- **GIVEN** a run has just passed
- **WHEN** the test runs again on the same stack
- **THEN** it reuses the load-test accounts, finds a free slot and passes again

#### Scenario: Default limits are unchanged

- **WHEN** the gateway starts without load-test overrides
- **THEN** its rate limits are the defaults from `.env.example`

### Requirement: One command to run

`pnpm load:test` from the repository root SHALL run the test against a stack running on the developer's machine, without installing k6 on the host. The target gateway URL SHALL be configurable. A CI workflow, triggered by hand or by a `load-test` label on a pull request, SHALL boot the stack, seed it and run the same test.

#### Scenario: Local run

- **GIVEN** infrastructure, Auth, Catalog, Booking and the gateway running locally with load-test limits
- **WHEN** a developer runs `pnpm load:test`
- **THEN** k6 runs in a container against the local gateway and prints the summary

#### Scenario: CI run

- **WHEN** a maintainer triggers the load-test workflow or labels a pull request `load-test`
- **THEN** the workflow starts the stack, runs the test and fails if the gate fails
