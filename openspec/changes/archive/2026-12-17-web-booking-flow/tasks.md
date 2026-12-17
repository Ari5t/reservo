# Tasks

## 1. App foundation

- [x] 1.1 Turn `apps/web` into a Next.js 16 App Router app. Add the dependencies from the proposal, Tailwind 4 with `@theme inline` on Solune tokens (D7), `next-intl` with `messages/en.json` (D7), and `src/config.ts` with Zod env validation (D5). Remove the placeholder entry and test. Add `WEB_PORT`, `GATEWAY_URL`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` and the `GATEWAY_TRUST_PROXY` note to `.env.example`. Verify:
  - `pnpm --filter @reservo/web build` and `typecheck` pass;
  - a unit test shows the config refuses `pk_live_` and a missing `GATEWAY_URL`.
- [x] 1.2 Add the gateway helper with forwarded IP and timeout (D1) and the problem mapping (D8), with a root `error.tsx` and `not-found.tsx` that use Solune components. Verify with unit tests for:
  - the forwarded-IP extraction;
  - each problem kind (`404`, `409`, `400`/`422` with field errors, `401`, `429`, `5xx`, timeout, network error).
- [x] 1.3 Build the end-to-end harness (D9):
  - the stub gateway with typed fixtures and a request log;
  - the Playwright config that starts the stub and `next start`;
  - an axe helper;
  - the `test:integration` script, which builds first.

  Verify with one smoke test: `/` renders through the stub and passes axe, and `pnpm --filter @reservo/web test:integration` exits 0.

## 2. Session

- [x] 2.1 Add cookies, the refresh in `proxy.ts`, the protected `/bookings/*` redirect and the `next` sanitizer (D2). Verify:
  - unit tests cover the cookie options and the sanitizer cases (`/bookings`, `//evil`, `https://evil.example`);
  - end-to-end tests cover the expired-access refresh, the revoked refresh and the signed-out redirect.
- [x] 2.2 Add the `/login` and `/register` pages as server actions with field and page errors, a header with the signed-in state, and sign out. Verify end-to-end tests for every `web-session` scenario:
  - new account;
  - email already used;
  - `next` back to the page;
  - foreign `next` ignored;
  - wrong password;
  - no token in HTML or `document.cookie`;
  - sign out with the gateway down;
  - `X-Forwarded-For` reaching the stub.

## 3. Find and choose

- [x] 3.1 Build `/` with venue cards, the category `Select`, "Load more" with the cursor trail and loading skeletons (D3). Verify end-to-end tests for "Filter by category", "Next page" and "Gateway down on search", each with axe.
- [x] 3.2 Build the venue page, server-rendered: details, services and courts, plus the not-found page (D3). Verify end-to-end tests for the details and for "Unknown venue" (status `404`), with axe.
- [x] 3.3 Build the slot picker: service and court `Select`, `Calendar` limited to the 14-day window, `TimeSlotGrid` with prices, everything kept in the URL (D3, D7). Verify:
  - unit tests for the date window in a time zone and for money formatting;
  - end-to-end tests for "Slots in venue time" (`Europe/Lisbon`, `18:00`, `€24.00`) and "Fully booked day", with axe.

## 4. Book and pay

- [x] 4.1 Build the hold server action with the stable `Idempotency-Key`, the slot-taken message and the sign-in hand-off (D4). Verify end-to-end tests for:
  - "Successful hold";
  - "Double submit" (two requests, one key, from the stub's log);
  - "Slot already taken";
  - "Signed out";
  - "Book by keyboard".
- [x] 4.2 Build the payment page with the summary, the hold countdown, the Payment Element, the polling while the payment is missing, and the redirect when the booking is not held (D5). Verify end-to-end tests, with Stripe.js blocked, for "Pending payment", "Payment not created yet" and the not-held redirect, with axe.
- [x] 4.3 Build the booking page with polling while held (D6) and not-found for unknown or foreign bookings. Verify end-to-end tests for "Confirmation arrives" (the stub flips the status after the second request) and for a foreign booking (`404`), with axe.

## 5. My bookings

- [x] 5.1 Build `/bookings` with venue names and local times, status `Badge`s, the cursor, and Cancel behind a `Dialog` as a server action. Verify end-to-end tests for "List", "Cancel after confirming", "Dialog dismissed" (no cancel request in the stub log) and the `409` message, with axe.

## 6. Docs and checks

- [x] 6.1 Write `docs/adr/0011-web-app-data-and-session.md` covering:
  - the Next.js server as the only gateway client;
  - httpOnly cookies with refresh in `proxy.ts`;
  - URL-driven pages instead of TanStack Query and React Hook Form;
  - Stripe tested by hand.

  Add `apps/web/README.md` (run, env, end-to-end tests, the manual Stripe run) and link it from the root README. Verify `pnpm format:check` passes.

- [x] 6.2 Run `pnpm turbo run lint typecheck test build`, `pnpm --filter @reservo/web test:integration` and `pnpm format:check`, and verify all exit 0.
- [ ] 6.3 Manual full-stack run, as far as the environment allows:
  - start the services and the gateway with `GATEWAY_TRUST_PROXY=1`, then the web app;
  - sign in as the seed client, hold a slot and open the payment page.

  With the developer's Stripe test keys, also pay with `4242 4242 4242 4242` and see "Confirmed". Record in this task what was and was not run.

  Run on 2026-12-17 (the Stripe payment was not done, so this task stays open):
  - **Ran:** the Docker stack that was already up (Postgres, RabbitMQ, Redis) with the Auth service already running; Catalog, Booking, Payments and Notifications from their `dist` builds, the gateway with `GATEWAY_TRUST_PROXY=1` and the web app with `next start` on `:3100`. No `.env` change: missing variables came from `.env.example`.
  - **Result against the real gateway:** signed in as `client@reservo.local`; opened Padel Club Lisboa; held a free slot (booking `8f5dcdc2-c1e1-4596-91f8-485db53614bb`, Thu 2026-12-17 12:30-14:00 Europe/Lisbon, 40.00 EUR); landed on `/bookings/<id>/pay` with the summary, the time left (09:54) and "Preparing your payment". My bookings listed the booking; Cancel and its confirmation dialog cancelled it (status `cancelled` in the Booking database).
  - **Not run:** the payment. There are no Stripe keys here, so Payments could not create a Payment Intent (`Invalid API Key provided: sk_test_******e_me`, the placeholder from `.env.example`) and the Payment Element was never shown. No Stripe account or key was created.
  - **Left behind:** that one cancelled booking, and two messages (`booking.held`, `booking.cancelled` of that booking) in the `payments.booking-events` queue, which Payments will process when it runs with a real key. Every process started for this run was stopped.

## Workflow follow-up

- Review against `specs/web-session` and `specs/web-booking`, then archive on this branch and check `web-booking-flow` in `openspec/roadmap.md`.
