# Proposal

## Why

The booking core works end to end through the gateway, but only through `curl`: there is no screen. `apps/web` is still a placeholder. A client has to be able to find a court, hold a slot, pay with Stripe test mode and see or cancel their bookings in a browser. That is the demo phase 1 exists for, and it is the first real consumer of Solune UI.

Phase 1 (booking core). Touches `apps/web` only. No service changes: the web server reaches the gateway, and the gateway's `GATEWAY_TRUST_PROXY` is set to trust it locally.

## What Changes

- A Next.js App Router app in `apps/web`, styled with Tailwind 4 on Solune tokens and built from `solune-ui` components.
- `next-intl` wired with one English locale and no locale prefix in URLs. All UI text comes from `messages/en.json`.
- Sign up, sign in and sign out:
  - The Next.js server talks to the gateway and keeps the access and refresh tokens in httpOnly cookies; the browser never sees a token.
  - An expired access token is refreshed once with the refresh token.
- Client pages:
  - **Search (`/`):** active venues, a category filter and "Load more" through the cursor.
  - **Venue (`/venues/[venueId]`):** server-rendered details, then a slot picker. The picker chooses service, court, date and a free slot with its price, in the venue's time zone.
  - **Hold:** "Book" holds the slot with an `Idempotency-Key`. A taken slot (409) shows a clear message and fresh slots.
  - **Payment (`/bookings/[id]/pay`):** the Stripe Payment Element in test mode, with the time left on the hold.
  - **Booking (`/bookings/[id]`):** the booking's status, refreshed until payment confirms it, the hold expires or it is cancelled.
  - **My bookings (`/bookings`):** the user's bookings, newest first, with cancel behind a confirmation dialog.
- Tests:
  - unit tests for the server-side session and gateway helpers;
  - Playwright end-to-end tests of every page against a stub gateway, with an axe check per page.
- **Roadmap:** the read-only owner bookings list moves to a new item, `owner-bookings`, right after this one. It needs a Booking endpoint that does not exist yet.

Out of scope:

- Dashboard pages and the owner list (`owner-bookings`).
- Reschedule. The API has no reschedule endpoint.
- The Ukrainian locale; the Docker image for `apps/web`; Lighthouse numbers.
- Paying for real in CI. A Stripe payment needs the developer's own test keys, so it is checked by hand.

## Capabilities

### New Capabilities

- `web-session`: how a person signs up, signs in and out on the web app, how the session is kept and refreshed, and which pages need it.
- `web-booking`: the client booking journey in the web app: search, venue and slot choice, hold, payment, booking status, My bookings and cancel.

### Modified Capabilities

None. The gateway, its route table and the API client are used as they are.

## Impact

- `apps/web`: new app code, config and tests. The placeholder entry and its test go away.
- New dependencies in `apps/web`:
  - runtime: `next`, `react`, `react-dom`, `next-intl`, `@stripe/stripe-js`, `@stripe/react-stripe-js`, `zod`;
  - workspace: `solune-ui`, `@reservo/api-client`, `@reservo/contracts`;
  - dev: Tailwind 4 with its PostCSS plugin, `@playwright/test`, `@axe-core/playwright`.
- `.env.example`: `WEB_PORT`, `GATEWAY_URL` for the web server, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_replace_me`, and a note that the gateway sets `GATEWAY_TRUST_PROXY=1` when it sits behind the web server.
- `openspec/roadmap.md`: the `web-booking-flow` line loses the owner list, and a new `owner-bookings` item follows it.
- `docs/adr/0011-web-app-data-and-session.md`.
