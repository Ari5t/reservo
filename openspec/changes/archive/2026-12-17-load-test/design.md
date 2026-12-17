# Design

## Context

- The hold path is gateway → Booking → Catalog (`GET …/availability`, 2-second timeout, ADR 0008) → Postgres insert guarded by the exclusion constraint. Payments, Notifications and the web app are not on that path, so the load test needs only Postgres, Redis, RabbitMQ, Auth, Catalog, Booking and the gateway.
- The gateway limits each IP to 300 requests and each user to 120 per 60-second window (`RATE_LIMIT_*`, ADR 0004). One k6 process is one IP, so default limits would answer most of 500 attempts with `429`.
- Services run as host processes (`pnpm --filter … start`); only infrastructure runs in Compose. There are no service images yet.
- Booking's pool holds 10 connections; Catalog answers availability from a 30-second Redis cache that `booking.held` invalidates.
- Access tokens live 15 minutes (`AUTH_ACCESS_TOKEN_TTL=900`), longer than a run.

## Goals / Non-Goals

**Goals:**

- A pass/fail gate that is decided by k6 thresholds and the exit code, with no human reading of numbers.
- Numbers worth putting in the README: attempt latency (p50/p95/max) at 500 concurrent, slot-search p95, counts per status.
- The same script locally and in CI.

**Non-Goals:**

- Load on payment, cancel or web pages.
- Service Docker images or a production-like deployment; that comes with the first deployment.
- Distributed or long soak tests.

## Decisions

1. **k6 in Docker, as a Compose service under profile `load`.** Image `grafana/k6` pinned by tag; the script is mounted read-only from `infra/k6/`; `BASE_URL` defaults to `http://host.docker.internal:3000` with `extra_hosts: host.docker.internal:host-gateway`, which works on Docker Desktop and Linux. `pnpm infra:up` does not start it (profiles), and `pnpm load:test` runs `docker compose … --profile load run --rm k6`. _Alternative:_ a host install of k6 (`brew install k6`) — one more tool on every machine and in CI.
2. **500 distinct users, reused across runs.** `setup()` registers `loadtest-001…500@reservo.local` with a password from `LOAD_TEST_PASSWORD` (ignoring `409` for existing accounts) and logs each in, in batches of 25 to keep Argon2 hashing from timing out. Each VU books with its own token. This is closer to the real race than one user with 500 keys, and it keeps per-user limits meaningful. _Alternative:_ the seeded client with 500 keys — would need the per-user limit raised too and tests a case that cannot happen in practice.
3. **Raise only the gateway's limits, through env, for the run.** The documented start command sets `RATE_LIMIT_IP_MAX` and `RATE_LIMIT_USER_MAX` high for that process only; `.env.example` stays as is. _Alternative:_ spoofing `X-Forwarded-For` per VU with `GATEWAY_TRUST_PROXY=1` — tests the proxy trust path, not the booking path, and teaches a bad pattern.
4. **The race scenario.** Executor `per-vu-iterations`, 500 VUs × 1 iteration, `maxDuration` 60 s, started after `setup()` so all VUs fire together. `setup()` reads the seeded Padel Club Lisboa venue, takes its first service and finds the first free slot from tomorrow onward via availability, so the slot is the same for every VU. Custom counters `booking_created`, `booking_conflict`, `booking_other`; thresholds `booking_created: count==1`, `booking_conflict: count==499`, `booking_other: count==0`. A `Trend` records attempt latency. `teardown()` cancels the winning hold. k6 VUs cannot pass data to teardown, so it asks each load-test user for their newest booking (`GET /bookings?limit=1`) and cancels the one that is `held` for this slot; 500 cheap reads.
5. **The slot-search scenario.** Starts after the race (`startTime`), `constant-arrival-rate` 50 req/s for 30 s over the venue's availability for a 7-day window, so both the cached and uncached paths are hit. Threshold `http_req_failed{scenario:search} == 0`; p95 threshold set from the first recorded run with headroom, and written into the script.
6. **Summary.** `handleSummary` prints the k6 text summary and writes `summary.json` to `infra/k6/results/` (gitignored), so CI can upload it as an artifact. Numbers go into the README by hand with the machine they came from.
7. **CI: on demand.** `.github/workflows/load-test.yml` runs on `workflow_dispatch` and on a pull request labelled `load-test` (the same pattern the AI evals will use; GitHub can dispatch only workflows already on `main`, so the label is how a branch proves it). On `ubuntu-latest`: install, `cp .env.example .env`, generate Auth keys into `.env`, `pnpm infra:up`, build, migrate Auth/Catalog/Booking, seed Auth and Catalog, start Auth, Catalog, Booking and the gateway (with raised limits) in the background, wait for their ports, run `pnpm load:test`, upload `summary.json`, dump service logs on failure. Not on every PR: it takes minutes and its timing varies on shared runners. _Alternative:_ run it on every PR — slow, flaky timing, little extra protection over the constraint's integration test.
8. **Bottlenecks get fixed, not hidden.** If the first runs show `503` (Catalog timeout) or `500` (pool exhaustion), the fix goes into this change — first candidate is the short in-process availability cache in Booking that ADR 0008 names — with its own test. Raising timeouts is not a fix.

## Risks / Trade-offs

- [Most losers are rejected by Catalog's cache, not by the constraint, once `booking.held` invalidates it] → the gate is still correct: the outcome is what matters, and the constraint is the backstop that makes the count exactly one. The ADR says so; the k6 numbers do not claim how many requests reached Postgres.
- [Teardown searching 500 users is clumsy] → acceptable at this size; if it shows up in run time, Booking's response id can be passed through a shared file instead.
- [Shared CI runners give noisy latency] → README numbers come from a named local machine; CI only enforces the pass/fail gate and a loose p95.
- [`host.docker.internal` differs across Docker setups] → `BASE_URL` overrides it; CI uses the same host-gateway mapping.
- [Leftover holds from a failed run block the slot] → the next run picks the first free slot, and holds expire after 10 minutes anyway.
