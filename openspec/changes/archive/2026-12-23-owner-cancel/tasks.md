# Tasks

## 1. Contracts

- [x] 1.1 Add the optional `cancelledBy` and `reason` to `booking.cancelled` v1, `cancelledBy` and `cancelReason` to `bookingJson`, and schemas for the cancellation body and the bulk answer (D1, D2). Verify unit tests for every scenario of "booking.cancelled says who and why", a reason that is blank, padded, 500 and 501 characters long, and that the existing contract tests pass.

## 2. Booking

- [x] 2.1 Add the migration with the two nullable columns and pass who and why through `transition()` into the row and the event; the client's cancellation records `client` (D2). Verify integration tests for both scenarios of "Who cancelled and why" and for "Cancelled by the venue" of "Read own bookings", and that the migration applies to a database with cancelled bookings.
- [x] 2.2 Add `cancelForVenue` and the owner route (D3, D4). Verify integration tests for every scenario of "Owner cancels a booking" and "Bookings that can no longer be cancelled", including a client token (`403`).
- [x] 2.3 Add the staff controller with the list and the single cancellation, and move the ownership check out of `listForVenue` (D3). Verify integration tests for every scenario of "Venue bookings for staff" and "Staff cancel a booking", with Catalog stopped, and that the owner list tests pass unchanged.
- [x] 2.4 Add the bulk cancellation in batches (D5). Verify integration tests for every scenario of "Staff cancel a venue's future bookings", the roles that get `403`, and a run that fails after its first batch and is finished by a repeat, with one event per booking.
- [x] 2.5 Write ADR 0018, add the row to the table of ADR 0017, and update the event and booking parts of `docs/architecture.md` (D9). Verify `pnpm format:check` passes.

## 3. Consumers

- [x] 3.1 Word the cancellation email by who cancelled (D7). Verify unit tests of the text for the client, the owner, staff, and an event without the fields, and integration tests for the scenarios of "Cancellation email".
- [x] 3.2 Check that Payments and Catalog accept the extended event without a code change. Verify an integration test in each that consumes a `booking.cancelled` with both fields: one full refund, and a freed slot.
- [x] 3.3 Remember the name and time zone of each venue an email named, for venues that are no longer public (D7a). Verify an integration test for "Venue suspended after the confirmation".

## 4. Gateway

- [x] 4.1 Add the four routes, then regenerate the OpenAPI document and `packages/api-client`. Verify tests for both scenarios of "Cancellation routes", with every role on every new route, that `/admin/venues/{venueId}` still goes to Catalog, and that the committed-copy check passes.

## 5. Business app

- [x] 5.1 Show who cancelled and why in the bookings list, and add the cancellation dialog and its action (D8). Extend the stub gateway. Verify end-to-end tests for every scenario of "Cancel a client's booking" and "Venue bookings list", a session lost before confirming, and axe checks of the page and the open dialog.

## 6. Admin app

- [x] 6.1 Add the bookings page of a venue, its link and its closed state for a moderator (D8). Extend the stub gateway. Verify end-to-end tests for every scenario of "Venue bookings for admins", the next page, an unknown venue (`404`), and an axe check.
- [x] 6.2 Add the dialog for one and for all bookings. Verify end-to-end tests for every scenario of "Cancel one booking" and "Cancel all future bookings", a session lost before confirming, and axe checks of both open dialogs.

## 7. Public site

- [x] 7.1 Show who cancelled and why in `/bookings` and `/bookings/[id]`. Verify end-to-end tests for every scenario of "Cancelled by the venue or by Reservo" and an axe check.

## 8. Integration checks

- [x] 8.1 Run `pnpm turbo run lint typecheck test`, then `pnpm turbo run build`, `test:integration` for the changed services and the three apps, `pnpm format:check` and `openspec validate --all --strict`. Verify all exit 0. Run the build after the type checks, not together with them: both write `.next`.
- [x] 8.2 Run the path on the real local stack with Stripe in test mode: a client pays for two bookings; the owner cancels one with a reason; an admin suspends the venue and cancels the rest. Verify that both payments end `refunded`, both emails are logged with their reasons, the client sees both reasons, and the first slot was offered again before the suspension. Use throwaway accounts and record in this task what ran and what was left behind. If the Stripe keys or the webhook listener are missing, record that instead of the refund check.

  Ran on 2026-12-23: auth, catalog, booking, payments, notifications and gateway as host processes after `db:migrate`, with `stripe listen` forwarding to the gateway (test mode; its signing secret passed in the environment), driven by a throwaway script against the gateway API; no app UI was clicked. Both bookings were paid with `pm_card_visa`. The owner cancelled the first ("Court flooded"): payment `refunded` and the slot offered again before the suspension. The admin suspended the venue and cancelled the rest ("Venue closed"): `cancelled` 1, payment `refunded`, a repeat cancelled 0. `GET /bookings` showed the client both reasons; both emails were logged with them. Found: the second email, sent for a suspended venue, names no venue and gives the time in UTC, because Notifications reads the venue from the public API, which hides it. Left behind: owner `tmp-owner-my0njm5s@reservo.local`, client `tmp-client-my0njm5s@reservo.local`, admin `tmp-admin-my0njm5s@reservo.local` (deactivated), venue `tmp-venue-my0njm5s` (suspended) with its two cancelled bookings, and their test-mode Stripe payments and refunds.

## Workflow follow-up

- Review against the specs, then archive on this branch and check `owner-cancel` in `openspec/roadmap.md`.
