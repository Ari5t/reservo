# Roadmap

The order of OpenSpec changes. Scope: `docs/architecture.md` (Current scope) and ADR 0007.

On "next": propose the first unchecked item with `/openspec-propose`, using its name as the change name. When a change is archived, check its item in the same commit.

## Phase 1: booking core

- [x] `bootstrap-monorepo`: pnpm + Turborepo, local infrastructure, CI
- [x] `auth-service`: register, login, JWT + refresh, roles, outbox
- [x] `api-gateway`: JWT validation, rate limits, idempotency, typed client
- [x] `catalog-availability`: venues, resources, pricing, free slots, busy-time projection
- [x] `booking-service`: `POST /bookings` with a 10-minute hold, lifecycle, exclusion constraint (409), outbox events, hold expiry worker
- [x] `payments-service`: Stripe test mode, Payment Intents, webhooks, saga with compensations and refunds
- [x] `notifications-minimal`: logged email on `booking.confirmed` and `booking.cancelled`
- [x] `solune-ui-booking`: tokens and only the components the booking screens need, Storybook, a11y checks
- [x] `web-booking-flow`: sign in and sign up, search, venue page, slot picker, payment, my bookings with cancel (English, `next-intl` wired)
- [x] `owner-bookings`: read-only bookings list for venue owners (Booking endpoint, gateway route, dashboard page)
- [x] `load-test`: k6, 500 concurrent attempts on one slot = exactly 1 booking; numbers in the README
- [x] `solune-ui-release`: Changesets, npm publishing as `solune-ui` 0.x, visual regression in CI
- [x] `web-ui-redesign`: Solune court style (tokens, bundled fonts, four new components) and the web screens rebuilt on it
- [x] `web-auth-ux`: one sign-in page with tabs and booking context, hold right after sign-in, wrong-role pages instead of a sign-in loop

## Phase 2: platform admin, business app, embeddable widgets

Decisions: ADR 0015 (separate apps), ADR 0016 (widgets), ADR 0017 (staff roles).

- [x] `admin-roles`: roles `superadmin`, `admin`, `moderator`; seeded superadmin; staff creation and deactivation with a temporary password changed on first sign-in; `accountType` (`client` or `owner`) on register; user blocking with `user.blocked` and `user.unblocked`
- [x] `venue-moderation`: venue status `pending`, `active`, `rejected`, `suspended` with reasons and events; search shows only `active`; existing venues migrate to `active`; blocked owner suspends their venues
- [x] `web-session-package`: move the gateway client, token refresh proxy, cookies and `safeNext` into `packages/web-session`, no change in `apps/web` behavior
- [x] `serialize-token-refresh`: simultaneous requests with one refresh token share a single refresh, so two tabs no longer end the session
- [x] `admin-app`: `apps/admin` for staff: sign-in, moderation queue, venues, users, staff management
- [x] `business-app`: `apps/business` for owners: move `/dashboard` out of `apps/web`, manage venues, courts, services, pricing, hours and exceptions, resubmit after rejection
- [x] `owner-cancel`: owner and admin cancel a booking with a reason; full refund; email to the client; admin bulk cancel of a venue's future bookings
- [x] `platform-stats`: `GET /admin/stats` in Auth, Catalog, Booking and Payments, aggregated by the gateway; dashboards in the admin and business apps (owner sees only their venues)
- [x] `embed-widgets`: `/embed` in `apps/web`, `embed.js` loader, `booking`, `availability` and `button` blocks, booking in a popup on Reservo, domain allowlist with `frame-ancestors`, theme settings and snippet builder in the business app
- [x] `solune-ui-components`: the shared components the apps still hand-build (tables, navigation, date and time fields, alerts), with MUI as the reference; kit only, no screen changes
- [x] `business-console-ui`: the owner app rebuilt on those components: side navigation, tabs, compact weekly hours, tables, adding in dialogs

Gate: a Playwright run of the whole path. An owner signs up and creates a venue, a moderator approves it, the owner embeds the widget on a page from another origin, a client books and pays through the popup, and the booking shows in the admin and owner stats.

## Phase 3: MCP + RAG

- [ ] `rag-search`: AI service indexes venue policies, hybrid retrieval behind the gateway, hit rate@5 evals
- [ ] `mcp-server`: booking tools and `search_docs`, stdio + HTTP, published to npm

## Later

Not scheduled. Add an item above only when the user asks.

- Support agent and chat widget, handoff, operator queue
- Two-factor sign-in (TOTP) for staff
- Staff accounts for a business, walk-in bookings by the owner, CSV export
- Analytics service with an event-driven read model
- Natural-language search
- Reviews service and review analytics
- Ukrainian locale
- Restaurants and barbershops
