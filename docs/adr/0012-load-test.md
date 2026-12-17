# ADR 0012: Load test: k6 in Docker, 500 distinct users, limits raised by environment

- Status: accepted
- Date: 2026-12-17
- Change: `openspec/changes/load-test`

## Context

Phase 1 ends with one gate: 500 concurrent attempts on one slot give exactly one booking. The exclusion constraint is proven by integration tests with a few dozen requests; nothing had exercised the whole path (gateway, Auth tokens, Catalog check, Booking, Postgres) under real concurrency.

## Decision

1. **k6 runs from the `grafana/k6` image** as a Compose service under profile `load` (`pnpm load:test`), so nobody installs k6 and `pnpm infra:up` does not start it. It reaches the host stack through `host.docker.internal` (`host-gateway` mapping, so it works on Docker Desktop and Linux). The services themselves run as host processes: there are no service images yet.
2. **500 distinct users, reused across runs.** `setup()` registers `loadtest-NNN@reservo.local` (a `409` means an earlier run did it) and logs each in, in batches of 25 so Argon2 does not time out. One user with 500 idempotency keys would test a case that cannot happen and would need the per-user limit raised too.
3. **Only the gateway's limits are raised, through environment variables on that process.** One k6 container is one IP, so default limits answer most attempts with `429`. Spoofing `X-Forwarded-For` per VU would test proxy trust, not booking. `.env.example` keeps the defaults.
4. **Pass or fail is k6's exit code.** Thresholds: exactly one `201`, 499 `409 slot-unavailable`, no other outcome, no failed slot-search request, and a slot-search p95 fixed from the first recorded run with headroom. `teardown()` cancels the winning hold, so runs repeat on one stack.
5. **CI runs it on demand**: `workflow_dispatch` and a pull request labelled `load-test`. Shared runners give noisy latency and the run takes minutes, so it is not on every PR; README numbers come from a named local machine.

## What the run does and does not show

Once the winner's `booking.held` reaches Catalog, its availability cache drops the slot and later attempts are refused by Catalog's check, not by the constraint. The gate is still correct, since the outcome is what matters and the constraint is the backstop that makes "exactly one" hold when two attempts pass the check together. The numbers do not claim how many requests reached Postgres.

## Findings fixed by the first runs

The first runs failed the gate for two reasons, both fixed in code rather than hidden by timeouts:

- **`502` from the gateway (`ECONNRESET`).** 500 requests became about 500 new connections to Booking at once, overflowing its listen backlog (`kern.ipc.somaxconn` is 128 on macOS). The gateway now caps requests in flight per upstream (`UPSTREAM_MAX_CONCURRENCY`, default 64); the rest wait in the gateway.
- **`500` from Booking (`40P01 deadlock detected`).** Concurrent inserts into a GiST exclusion constraint wait on each other and Postgres aborts one. Booking now takes `pg_advisory_xact_lock` on the resource id at the start of the hold transaction, so attempts on one resource take turns. The constraint still decides the outcome.

## Consequences

- A resource's hold attempts are serialized; each transaction is a few milliseconds, so one court is not a bottleneck. Different resources do not wait for each other.
- Beyond 64 requests in flight to one upstream the gateway queues, so latency grows instead of errors; the upstream timeout still applies to each call after it starts.
- The load-test accounts stay in the local Auth database.
