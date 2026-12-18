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

## Phase 2: MCP + RAG

- [ ] `rag-search`: AI service indexes venue policies, hybrid retrieval behind the gateway, hit rate@5 evals
- [ ] `mcp-server`: booking tools and `search_docs`, stdio + HTTP, published to npm

## Later

Not scheduled. Add an item above only when the user asks.

- Support agent and chat widget, handoff, operator queue
- Natural-language search
- Reviews service and review analytics
- Ukrainian locale
- Restaurants and barbershops
