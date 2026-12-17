# Tasks

## 1. Runner

- [x] 1.1 Add the `k6` service to `infra/docker-compose.yml` under profile `load` (pinned `grafana/k6` tag, `infra/k6` mounted read-only, `infra/k6/results` writable, `BASE_URL` default `http://host.docker.internal:3000`, `extra_hosts: host.docker.internal:host-gateway`, `LOAD_TEST_PASSWORD` passed through), `LOAD_TEST_PASSWORD` in `.env.example`, `infra/k6/results/` in `.gitignore`, and root script `pnpm load:test` (D1). Verify `docker compose --env-file .env -f infra/docker-compose.yml config -q` passes and `pnpm infra:up` still starts only Postgres, Redis and RabbitMQ.

## 2. Script

- [x] 2.1 Write `infra/k6/booking-race.js` `setup()`: register-or-reuse `loadtest-001…500@reservo.local` in batches of 25, log them in, pick the seeded Lisbon padel venue, its first service and the first free slot from tomorrow (D2, D4). Verify a run with `--vus 1 --iterations 1` against the local stack logs the chosen slot and 500 tokens.
- [x] 2.2 Add the race scenario: 500 VUs × 1 iteration, distinct `Idempotency-Key`s, counters `booking_created` / `booking_conflict` / `booking_other` (409 counts only with problem type `slot-unavailable`), attempt latency trend, and thresholds `==1`, `==499`, `==0` (D4). Verify a run against a gateway with default limits fails with a non-zero exit and `booking_other` > 0 (the 429s), which shows the gate rejects bad outcomes.
- [x] 2.3 Add `teardown()` that cancels the winning hold (D4). Verify two passing runs in a row on the same stack (spec scenario "Two runs in a row").
- [x] 2.4 Add the slot-search scenario after the race and `handleSummary` writing `infra/k6/results/summary.json` (D5, D6). Verify the summary shows slot-search p95 and `http_req_failed` for that scenario is 0.

## 3. Gate

- [x] 3.1 Run the full test locally against Auth, Catalog, Booking and the gateway started with `pnpm --filter … start` and raised `RATE_LIMIT_*` (D3). Verify exit code 0 with exactly 1 created and 499 conflicts. If any other status appears, fix the cause in the service with a test for it (D8, first candidate a short availability cache in Booking), and rerun until it passes.
- [x] 3.2 Fix the slot-search p95 threshold in the script from the first passing run, with headroom, and verify the next run still passes.

## 4. CI

- [ ] 4.1 Add `.github/workflows/load-test.yml` (`workflow_dispatch` and `pull_request` labelled `load-test`) that sets up `.env` and Auth keys, starts infra, builds, migrates and seeds, starts the four services in the background with raised limits, waits for their ports, runs `pnpm load:test`, uploads `summary.json`, prints service logs on failure and tears down (D7). Verify by opening the PR, adding the `load-test` label and checking the job passes.

## 5. Docs

- [x] 5.1 Write ADR 0012 (k6 in Docker, distinct users, env-raised limits, cache vs constraint, CI on demand), add a README "Load test" section with how to run it and the measured numbers (counts per status, attempt p50/p95/max, slot-search p95, the machine), and update the README layout line for `infra/`. Verify `pnpm format:check` passes.
- [x] 5.2 Run `pnpm turbo run lint typecheck test` and `pnpm format:check`, plus `test:integration` for any service changed in 3.1, and verify all exit 0.

## Workflow follow-up

- Archive the change and check `load-test` in `openspec/roadmap.md` in the same branch and PR.
