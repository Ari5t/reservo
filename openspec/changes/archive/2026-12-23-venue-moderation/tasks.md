# Tasks

## 1. Contracts

- [x] 1.1 Add `venueStatuses`, the `owner_blocked` constant, the reason DTO, the staff list query, the staff venue and staff list schemas, and `status` and `statusReason` on `venueJson` (D6, D7). Verify unit tests: a blank and a 501-character reason name `reason`, the reason is trimmed, an unknown `status` filter fails, `limit` bounds.

## 2. Catalog: status

- [x] 2.1 Add the columns and the hand-edited migration (D1), and seed venues as `active`. Verify integration tests: a venue inserted at migration `0000` is `active` after migrating and a new one is `pending`; the seed test finds three `active` venues.
- [x] 2.2 Filter the public list and `loadVenue`'s public view on `active`, and return the status in owner reads. Give the test helper in `test-support/api.ts` a way to make a venue active, and use it in the existing tests that read publicly. Verify integration tests for "New venue", "Venue that is not active" and "Pending venue" (availability).

## 3. Catalog: decisions

- [x] 3.1 Add the transition table as a pure module (D2). Verify a unit test over every action and starting status.
- [x] 3.2 Let `VenueChanges` serve staff changes (D3), and add the approve, reject, suspend and restore endpoints with their roles. Verify integration tests for every scenario of "Approve and reject", "Suspend and restore" and "Invalid moderation requests", for "Staff approval" (`venue.updated`) and for "Suspension invalidates the cache".
- [x] 3.3 Add the staff list and read. Verify integration tests for every scenario of "Staff venue list" and "Staff venue read".
- [x] 3.4 Add the owner's resubmit endpoint. Verify integration tests for every scenario of "Owner resubmits a rejected venue", including `404` for another owner.

## 4. Catalog: blocked owner

- [x] 4.1 Add `UserEventsService` with the `catalog.user-events` queue (D5). Verify integration tests through RabbitMQ:
  - every scenario of "Blocked owner's venues", with the race run in both commit orders;
  - one `venue.updated` per changed venue;
  - a cached availability answer becomes `404` after the block;
  - `user.unblocked` changes nothing.
- [x] 4.2 Add the `pending` to `rejected` rule for a blocked owner to ADR 0017, and `user.blocked` to Catalog's consumed events in `docs/architecture.md`. Verify `pnpm format:check` passes.

## 5. Gateway and clients

- [x] 5.1 Add the routes (D7), regenerate `openapi.json` and the API client, and add the new fields to the `apps/web` stub fixtures. Verify:
  - the route table test covers upstream, access and idempotency of every new route;
  - the OpenAPI and client sync tests pass;
  - `@reservo/web` typechecks and its end-to-end tests pass.
- [x] 5.2 Extend the gateway end-to-end tests against real services: `openSlot` has the seeded superadmin approve the venue; a moderator gets `403` on suspend; a hold at a suspended venue is `422` while an earlier booking there stays unchanged and its owner can still list it; blocking the owner through Auth takes the venue out of `GET /venues`.
- [x] 5.3 Add the endpoints, the statuses and the queue to the Catalog section of `README.md`. Verify the documented paths match the route table.

## 6. Integration checks

- [x] 6.1 Run `pnpm turbo run lint typecheck test build`, the integration suites of `@reservo/catalog`, `@reservo/booking`, `@reservo/gateway` and `@reservo/web`, and `pnpm format:check`. Verify all exit 0.
- [x] 6.2 Manual run on the real stack through the gateway: migrate the existing local database, check that the seeded venues are still listed, create a venue as an owner, reject, resubmit and approve it, suspend and restore it, then block its owner. Record what ran in this task.

  Ran on 2026-12-23 against the existing local volumes: `pnpm infra:up`, the Auth and Catalog `db:migrate`, the Auth `db:seed` (users already there), then the built Auth, Catalog and gateway. The three seeded venues were listed before and after. A new owner's venue was `pending`, not listed and `404`; it was in the queue, rejected with a reason (seen by the owner), resubmitted, approved (a second approve gave `409`) and listed; suspended it left the list and restored it returned. Blocking its owner left it `suspended` with `owner_blocked` and out of the list. The test owner and venue stay in the local database.

## Workflow follow-up

- Review against the specs, then archive on this branch and check `venue-moderation` in `openspec/roadmap.md`.
