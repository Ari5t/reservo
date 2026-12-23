# Tasks

## 1. Shared session

- [x] 1.1 Stop redirecting server actions in `createSessionProxy` and remove the workaround from `apps/admin/src/proxy.ts` (D2). Verify unit tests: a signed-out action passes, an expired access token is still refreshed once for it, a refused refresh clears the cookies and passes, a plain `POST` and a `GET` still redirect. The end-to-end test for a lost session in `apps/admin/e2e/auth.spec.ts` passes unchanged.
- [x] 1.2 Cover the bug in `apps/web`. Verify an end-to-end test for each scenario of "Session lost before a form is submitted" in `web-session`; the first fails without 1.1. Make the axe helper in `apps/web/e2e/helpers.ts` wait for the page title, as the admin helper does, because the check is flaky without it.

## 2. App shell and sign-in

- [x] 2.1 Create the `apps/business` workspace: scripts, configs, layout, i18n, `not-found`, `error`, configuration with `GATEWAY_URL` and `WEB_URL`, no framing, `noindex`, `BUSINESS_PORT` in `.env.example`. Verify `pnpm install --frozen-lockfile` passes, the lockfile still has one `next@<version>(...)` snapshot without a manual edit, a unit test covers the configuration, and the build succeeds.
- [x] 2.2 Add the stub gateway and the Playwright setup (D9). Verify end-to-end tests that a missing `WEB_URL` stops the app at start and that a response forbids framing.
- [x] 2.3 Add the session wiring (`rb` prefix, proxy), `/login`, `/register`, sign-out, the console layout, the header and the forbidden page (D1). Verify end-to-end tests for every scenario of "Owner sign-up", "Owner sign-in", "Owners only" and "Separate session", an account created whose sign-in then fails, and an axe check of the three pages.

## 3. Venues

- [ ] 3.1 Add `parseMoney`, `formatMoney` and the currency list (D4). Verify a unit test with whole, one- and two-decimal amounts, a comma, and refused input: three decimals, a sign, letters, an empty string, an amount above the contract's limit.
- [ ] 3.2 Add `/venues` and `/venues/new` with the redirect from `/` (D3, D5). Verify end-to-end tests for every scenario of "Venue list" and "Create a venue", the preselected browser time zone, and axe checks.
- [ ] 3.3 Add the venue layout and page: status, reason, resubmit and what is missing. Verify end-to-end tests for every scenario of "Moderation status", "What is missing" and "Someone else's venue" with a malformed id, a unit test of the missing items (including a service whose only court is archived), and an axe check.
- [ ] 3.4 Add editing and archiving. Verify end-to-end tests for every scenario of "Edit and archive a venue", with the exact `PATCH` body, and an axe check of the open confirmation. Later groups check that their pages offer no change for an archived venue.

## 4. Courts, services and prices

- [ ] 4.1 Add the courts page. Verify end-to-end tests for every scenario of "Courts", an unknown attribute that survives an edit, an archived venue, and axe checks of the page and its open dialogs.
- [ ] 4.2 Add the service list, creation and editing. Verify end-to-end tests for every scenario of "Services", a venue without active courts, archiving, an archived venue, the "Gateway down while saving" scenario of "Failed changes", and axe checks.
- [ ] 4.3 Add peak prices to the service page. Verify end-to-end tests for every scenario of "Peak prices", removing one, a window with the end before the start, no weekday chosen, and an axe check.

## 5. Schedule and bookings

- [ ] 5.1 Add the opening hours form (D6). Verify a unit test of the conversion to and from the API (midnight, order, errors mapped to weekdays), and end-to-end tests for both scenarios of "Opening hours" and for "Opening hours by keyboard", an archived venue, and an axe check.
- [ ] 5.2 Add exceptions. Verify end-to-end tests for every scenario of "Closures and special hours", removing one, a past exception that is not listed, and axe checks.
- [ ] 5.3 Move the bookings list from `apps/web`, with its date helpers and their tests. Verify the end-to-end tests of `apps/web/e2e/dashboard.spec.ts` for the list pass here at the new address: venue time, summer time, no bookings, someone else's venue, "Load more", the calendar.

## 6. Public site

- [ ] 6.1 Remove the dashboard, `homeFor`, their messages and tests from `apps/web`; add `BUSINESS_URL`, the "For business" link and the new wrong-role page (D8). Verify unit tests of the configuration, end-to-end tests for "Link to the business app", "Pages for players" and "Owner home", and `rg -i dashboard apps/web/src apps/web/e2e apps/web/messages` finds only the test of the old address.
- [ ] 6.2 Write `apps/business/README.md`; update `README.md` (diagram, layout, run steps), `apps/web/README.md`, `docs/architecture.md`, `.env.example`, and ADR 0015 with the decision on boilerplate (D7) and the shared proxy rule. Verify `pnpm format:check` passes and the documented commands work.

## 7. Integration checks

- [ ] 7.1 Run `pnpm turbo run lint typecheck test`, then `pnpm turbo run build`, `test:integration` for `@reservo/web`, `@reservo/admin` and `@reservo/business`, `pnpm format:check` and `openspec validate --all --strict`. Verify all exit 0. Run the build after the type checks, not together with them: both write `.next`.
- [ ] 7.2 Run the business app on the real local stack: sign up as an owner, create a venue, add a court, a service with a peak price, opening hours with a midnight end and a closure; a moderator rejects it; the owner reads the reason and resubmits; the moderator approves; the public site then offers slots with the peak price and none on the closed date. Use throwaway accounts and record in this task what ran and what was left behind.

## Workflow follow-up

- Review against the specs, then archive on this branch, delete the retired `web-dashboard` spec with the archive, and check `business-app` in `openspec/roadmap.md`.
