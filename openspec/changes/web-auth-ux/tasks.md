# Tasks

The approved layout is the mockup described in `design.md`: a two-column card with the booking context on a court-green panel at the left and the form at the right, with tabs on top of the form. Kit work verifies with `pnpm --filter solune-ui test`. Web work verifies with `pnpm --filter @reservo/web lint typecheck test` and, where named, `pnpm --filter @reservo/web test:integration`.

## 1. Kit

- [x] 1.1 Add `Tabs` in `packages/ui/src/tabs/` on RAC `Tabs`/`TabList`/`Tab`/`TabPanel`, styled as a segmented control (`surface-sunken` track, selected tab on `surface` with a hairline, 32px tabs). Export it from `src/index.ts`, add stories with a `play` step for the Switch by keyboard scenario, and keep the a11y check passing in both themes. Update the exports test to expect `Tabs`.
- [x] 1.2 Add `showPasswordLabel` and `hidePasswordLabel` to `TextField`. With both set and `type="password"`, render a ghost RAC `ToggleButton` inside the field that switches the input between `password` and `text`. Its label follows the state. Add a story with a `play` step for the Reveal a password scenario.
- [x] 1.3 Regenerate visual baselines in the pinned container (`visual/docker.sh`) for the new and changed stories, and add a minor changeset for `solune-ui`. Verify `pnpm --filter solune-ui test:visual` passes.

## 2. Wrong role

- [x] 2.1 In `server/problem.ts`, map `403` to a new `forbidden` outcome. In `server/unwrap.ts`, call Next's `forbidden()` for it. Update `problem.test.ts` and add a unit test for `unwrap`.
- [x] 2.2 Add a `/bookings` layout that calls `forbidden()` for owners, as the dashboard layout does for non-owners.
- [x] 2.3 Make `app/forbidden.tsx` role-aware:
  - an owner sees "This page is for players", with "Go to dashboard" and "Sign out";
  - a client sees "This page is for venue owners", with "Find a court" and "Sign out";
  - signed out, it keeps the generic text.

  Add e2e tests for Owner opens My bookings and Client opens the dashboard, including that neither is redirected to `/login`.

- [x] 2.4 Make `holdSlotAction` return `error: 'forbidden'` on a `forbidden` outcome. The picker then shows "Owner accounts can't book. Sign in with a player account to book." Add an e2e test for Owner presses Book.

## 3. Sign-in page

- [ ] 3.1 Add `lib/next-path.ts` helpers:
  - `homeFor(role)` returns `/dashboard` for owners and `/` otherwise;
  - `parseBookingNext(next)` returns `{ venueId, service, court, date, slot }` for a same-site `/venues/<uuid>?…` with all four values, and `undefined` otherwise.

  Unit-test both, including a foreign URL, a missing slot and a non-uuid venue.

- [ ] 3.2 Move the gateway call of `holdSlotAction` into a server-only `holdSlot(choice, key)` that returns the outcome. `holdSlotAction` keeps its behaviour on top of it. Verify the existing hold e2e tests still pass.
- [ ] 3.3 Rebuild `/login` as `AuthPanel`, a client component with kit `Tabs` ("Sign in", "Create account"):
  - The email lives in shared state, so switching tabs keeps it.
  - Each tab has its own form and action.
  - The password field has the reveal control.
  - The initial tab comes from `?mode=register`, and `router.replace` keeps `mode` in the URL.
  - `/register` becomes a redirect to `/login?mode=register` that keeps `next`.

  Update the auth e2e tests and add tests for Email kept across tabs, Old address and Password can be revealed.

- [ ] 3.4 Show the booking context on the login page:
  - When `parseBookingNext(next)` gives a choice, load the venue and availability on the server, find the slot, and pass its venue, court, date, time range and price to `AuthPanel`.
  - Render them on the court-green panel with "We hold it for 10 minutes while you pay."
  - Otherwise show the plain panel from the mockup.
  - Generate an idempotency key at render and put it in a hidden field of both forms.

  Add e2e tests for Context shown and Plain sign-in, and keep the axe check passing.

- [ ] 3.5 Update `loginAction` and `registerAction`:
  - After signing in, with a booking choice in `next`, call `holdSlot` with the hidden key.
  - `ok` goes to `/bookings/<id>/pay`.
  - `conflict` goes to `next` with `notice=slot-taken`.
  - `forbidden` goes to `next` with `notice=owner-cannot-book`.
  - Anything else goes to `next`.
  - Without a choice: `next`, or `homeFor(role)` from the new access token when `next` is `/`.

  The venue page reads `notice` and passes it to `SlotPicker`'s alert. Add e2e tests for Hold right after sign-in, Taken while signing in, New account and Owner home.

- [ ] 3.6 Make the login page redirect a signed-in visitor to `safeNext(next)`, or to `homeFor(currentRole())` without `next`. Add an e2e test for Already signed in.

## 4. Wrap-up

- [ ] 4.1 Run `pnpm turbo run lint typecheck test build`, `pnpm format:check`, `pnpm --filter @reservo/web test:integration` and `pnpm --filter solune-ui test:visual`. All must pass.

## Workflow follow-up

- Check `web-auth-ux` in `openspec/roadmap.md` in the archive commit.
- Review the implementer's commits against this file and the three spec deltas, then check by hand in the browser:
  - Book while signed out, sign in, then land on payment.
  - Owner on `/bookings`.
  - Switch tabs and confirm the email is kept.
- Then archive and open the PR. The base is `main` once `web-ui-redesign` (PR 19) is merged; otherwise it is `web-ui-redesign`.
