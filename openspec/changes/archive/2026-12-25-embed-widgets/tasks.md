# Tasks

## 1. Backend

- [x] 1.1 Contracts: the origin pattern, the list body and answer, the block, theme and radius values, and `accentFits` (D1, D3). Verify unit tests for every valid and invalid origin in the specs, 20 and 21 origins, duplicates, upper case, punycode, ports, and accents just above and below the limit in both themes; and a test that the backgrounds used match Solune's tokens.
- [x] 1.2 Catalog: the migration, `PUT` and `GET /venues/{id}/embed` (D1). Verify integration tests for every scenario of "Websites that may embed a venue" and "Public read of the embedding list", an archived and a new venue, and that the migration applies to a database with venues.
- [x] 1.3 Gateway: the two routes, the OpenAPI document and `packages/api-client`. Verify tests for both scenarios of "Embedding routes" with every role, and that the committed-copy check passes.

## 2. Widget pages

- [x] 2.1 Forbid framing of the public site (D2). Verify an end-to-end test for "Framed booking page".
- [x] 2.2 Split the slot picker and its server code (D4). Verify that all existing end-to-end tests of `apps/web` pass unchanged.
- [x] 2.3 The proxy rule for `/embed`, the theme header, the layout without the site header, and the appearance (D2, D3). Verify unit tests of the framing rule and the styles, and end-to-end tests for the header in "Listed website" and "Gateway down", an unknown venue, a malformed id, and every scenario of "Widget appearance".
- [x] 2.4 The three blocks and the unavailable state. Extend the stub gateway. Verify end-to-end tests for every scenario of "Availability block", "Button block" and "Venue that cannot be booked", choosing service, court, date and slot in the `booking` block with the appearance kept, that no cookie is set, and axe checks of each block in both themes.

## 3. Loader and popup

- [x] 3.1 `embed.js` and the height messages (D7). Serve a host page from another site in the tests (`127.0.0.1` against `localhost`). Verify end-to-end tests for every scenario of "Loader script" and "Height follows the content", and for "Unlisted website".
- [x] 3.2 `/book` and opening the popup (D5). Verify end-to-end tests for every scenario of "Booking in a popup" and "Choose and book", and that the gateway receives no booking request when a signed-in client only opens `/book`.
- [x] 3.3 The way back (D6). Verify end-to-end tests for every scenario of "Return after booking" and "Messages between windows", from the host page through sign-in and hold to the confirmed booking, with the stub confirming the payment.

## 4. Business app

- [x] 4.1 The "Widget" page with the list of websites (D8). Extend the stub gateway. Verify unit tests of turning lines into origins, and end-to-end tests for every scenario of "Websites for the widget", an archived venue, someone else's venue, and a session lost before saving.
- [x] 4.2 The builder with preview, snippet and "Copy" (D8). Verify end-to-end tests for every scenario of "Widget builder", and that the copied text is the snippet shown.

## 5. Docs

- [x] 5.1 Add an update to ADR 0016 (the list endpoint, the opener chain, "Back to the site", no hold on `GET`, no language setting), and update `docs/architecture.md` and the README with the snippet, the `reservo:booked` event and `test:stack`. Verify `pnpm format:check` passes.

## 6. Integration checks

- [x] 6.1 Run `pnpm turbo run lint typecheck test`, then `pnpm turbo run build`, `test:integration` for Catalog, the gateway and the web and business apps, `pnpm format:check` and `openspec validate --all --strict`. Verify all exit 0. Run the build after the type checks, not together with them: both write `.next`.
- [x] 6.2 Write the phase 2 gate run (D9) and run it on the real local stack after `db:migrate`, with Stripe in test mode. Verify that it passes, and record in this task what ran and what was left behind. If the Stripe keys or the webhook listener are missing, record how far it got instead.
  - Ran on 2026-12-25: `db:migrate` for Auth, Catalog, Booking, Payments and Notifications, then all six services, the three apps (`next start`) and `stripe listen` with the test keys from `.env`. `pnpm --filter @reservo/web test:stack` passed (1 test, 12 s), paid with Stripe's test card. `WEB_URL` is not in the local `.env`, so it was passed to the business and admin apps when starting them.
  - Left behind, including the runs made while writing the test: 7 `tmp-gate-` owners, 6 `tmp-gate-` clients, 6 active `tmp-gate-` venues, 1 confirmed booking and 5 held ones that expire when Booking next runs, and their test-mode Payment Intents in Stripe.
  - Run again after the review fixes, on the same stack: passed (1 test, 14 s). It left one more `tmp-gate-` owner, client and active venue with a confirmed booking.

## Workflow follow-up

- Review against the specs, then archive on this branch and check `embed-widgets` in `openspec/roadmap.md`.
