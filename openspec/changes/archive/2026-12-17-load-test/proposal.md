# Proposal

## Why

Phase 1 ends with one gate: 500 concurrent attempts to book one slot must produce exactly one booking. The exclusion constraint and the integration tests prove the rule for a handful of requests; nothing yet proves it under real concurrency through the whole path (gateway, Auth tokens, Catalog validation, Booking, Postgres), and the README has no numbers to show.

## What Changes

- A k6 script in `infra/k6/` that holds one free slot with 500 virtual users at once through the gateway, each a different client with its own `Idempotency-Key`, and fails unless exactly one gets `201` and every other gets `409 slot-unavailable`.
- A second k6 scenario that measures p95 latency of slot search (`GET /venues/:venueId/availability`) through the gateway.
- k6 runs from the `grafana/k6` Docker image as a Compose service under a `load` profile, so nobody installs k6; one root command, `pnpm load:test`, starts it against a locally running stack.
- The run cleans up after itself: the winning hold is cancelled in teardown, so the slot is free for the next run.
- A GitHub Actions job, run by hand or by a `load-test` label on a PR, that boots the stack (infra, Auth, Catalog, Booking, gateway), seeds it and runs the same script, so the gate is reproducible outside one laptop.
- If the run shows errors other than `409` (for example `503` from Booking's 2-second Catalog timeout under load), the bottleneck is fixed in this change; the gate is not met by loosening the check.
- README: how to run it, and the measured numbers (successes, conflicts, errors, p95 of the booking attempt and of slot search, machine used).
- ADR 0012: how the test is built (k6 in Docker, distinct users, raised gateway limits for the run only).

## Capabilities

### New Capabilities

- `load-testing`: the concurrency gate for booking a slot and the slot-search latency measurement, how they run locally and in CI, and what they report.

### Modified Capabilities

- `api-gateway`: the first runs failed with `502` because 500 simultaneous requests overflowed Booking's listen backlog, so the gateway now caps requests in flight per upstream (`UPSTREAM_MAX_CONCURRENCY`) and queues the rest. Rate limits stay as they are; the run raises them through environment variables.

## Impact

- New: `infra/k6/`, a `k6` service in `infra/docker-compose.yml` (profile `load`, not started by `pnpm infra:up`), `pnpm load:test`, an on-demand workflow, ADR 0012, README section.
- Auth: up to 500 load-test users (`loadtest-NNN@reservo.local`) are registered on the first run and reused afterwards.
- Services: the gateway gains the per-upstream concurrency cap; Booking takes a per-resource advisory lock in the hold transaction, because concurrent inserts into the exclusion constraint deadlocked (`40P01`) under load.
- No new npm dependencies.
