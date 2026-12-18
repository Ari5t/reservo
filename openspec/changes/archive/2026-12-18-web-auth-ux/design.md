# Design

## Context

- `/login` and `/register` render `AuthForm` in two modes; `loginAction` redirects to `safeNext(next)`, `registerAction` always to `/`.
- `holdSlotAction` sends a signed-out visitor to `loginHref(next)`, where `next` is the venue page with `service`, `court`, `date` and `slot` in the query. The venue page makes a fresh `crypto.randomUUID()` idempotency key per render.
- `toOutcome` in `server/problem.ts` maps both `401` and `403` to `unauthorized`, and `unwrap` turns that into a redirect to `/login`. This is the owner loop on `/bookings`.
- `next.config.ts` already enables `experimental.authInterrupts`; `(dashboard)/layout.tsx` calls `forbidden()` for non-owners, and `app/forbidden.tsx` shows a generic message.
- The approved mockup is the reference for the layout: a two-column card, booking context on the court-green panel at the left, the form at the right, tabs on top of the form.

## Goals / Non-Goals

**Goals:**

- One route for both auth forms; the slot is held right after signing in from "Book".
- `403` means wrong role everywhere in the web app, never a lost session.

**Non-Goals:**

- No change to Auth, the gateway, cookies or the refresh flow.
- No client-side auth state; everything stays in server actions and cookies.

## Decisions

**One page, tabs in the client.** `/login` renders a client `AuthPanel` with kit `Tabs` ("Sign in", "Create account"). It holds the email in React state shared by both forms, so switching keeps it. Each tab has its own `<form>` and its own server action, because the actions differ. The initial tab comes from `?mode=register`. Switching tabs updates `mode` in the URL with `router.replace` so a reload keeps the tab. `/register/page.tsx` becomes a server redirect to `/login?mode=register` with `next` passed on. Alternative: one form whose action branches on a hidden `mode`; rejected, it mixes the two error sets and autocomplete hints.

**Booking context is read from `next`, on the server.** A pure helper `parseBookingNext(next)` in `lib/` returns `{ venueId, service, court, date, slot }` when `next` is `/venues/<uuid>?…` with all four values, otherwise `undefined`. Unit-tested. The login page then loads the venue and that day's availability with the existing `getVenue` and `getAvailability`, finds the slot, and passes the formatted context (venue, court, date, time range, price) to `AuthPanel`. Any failure (unknown venue, slot gone, gateway down) drops the context silently; sign-in still works. Alternative: pass the context in the query string; rejected, the price and names would be untrusted input.

**The hold runs inside the auth action.** `holdSlotAction`'s gateway call moves into a server-only function `holdSlot(choice, key)` that returns the outcome. `holdSlotAction` keeps its behaviour on top of it. After a successful sign-in or sign-up, `loginAction` and `registerAction` check `parseBookingNext(next)`. When there is a choice, they call `holdSlot` with an idempotency key that the login page generated at render and put in a hidden field, the same pattern as the venue page. The results map as follows:

- `ok` goes to `/bookings/<id>/pay`.
- `conflict` goes to `next` with `notice=slot-taken`.
- `forbidden` goes to `next` with `notice=owner-cannot-book`.
- Anything else goes to `next`.

The venue page reads `notice` and passes it to `SlotPicker`, which shows the matching message in its alert. The choice itself comes from `next`, not from hidden fields, so nothing extra crosses the trust boundary. `bookingCreateDto` still validates it.

**`forbidden` outcome.** `toOutcome` maps `403` to a new `{ kind: 'forbidden' }`. `unwrap` calls Next's `forbidden()` for it. `holdSlotAction` returns a new `error: 'forbidden'` state, and the picker shows "Owner accounts can't book. Sign in with a player account to book." `app/forbidden.tsx` becomes role-aware with `currentRole()`:

- An owner sees "This page is for players", with "Go to dashboard" and "Sign out".
- A client sees "This page is for venue owners", with "Find a court" and "Sign out".
- Signed out, the page keeps today's generic text.

`/bookings` also gets a layout that calls `forbidden()` for owners before calling the gateway, mirroring the dashboard layout.

**Role home and signed-in redirect.** `homeFor(role)` returns `/dashboard` for `owner` and `/` otherwise. With no `next` (a plain `/`), `loginAction` decodes the role from the new access token with the existing `roleFromToken` and goes to `homeFor(role)`. The login page redirects a signed-in visitor (access cookie present) to `safeNext(next)`, or to `homeFor(currentRole())` when `next` is absent.

**Kit: `Tabs` and password reveal.** `Tabs` wraps RAC `Tabs`, `TabList`, `Tab` and `TabPanel`. Props: `aria-label`, `items: { key, label, content }[]`, `selectedKey`, `onSelectionChange`. It is styled as the segmented control from the mockup: `surface-sunken` track, selected tab on `surface` with a hairline. `TextField` gets `showPasswordLabel` and `hidePasswordLabel`. When both are given and `type="password"`, a ghost `ToggleButton` inside the field switches the input type. Its `aria-label` follows the state, and `aria-pressed` comes from RAC. The labels come from the app, so the kit holds no English text.

**Copy.** Button labels are "Sign in", "Create account", "Sign in and hold slot" and "Create account and hold slot". The context panel's note is "We hold it for 10 minutes while you pay." The client's error copy is unchanged.

## Risks / Trade-offs

- **The login page makes two gateway calls when it shows a context.** These calls only run when `next` holds a full choice, and the gateway caches the venue for 30 seconds.
- **The idempotency key is made at login render, so the same render submitted twice holds once.** A reload makes a new key; the exclusion constraint still prevents a double hold.
- **An owner who signs in from the booking context gets the `owner-cannot-book` notice on the venue page.** This is intended, and it is covered by the owner scenario.
- **`notice` in the URL is visible and can be forged.** It only picks one of two fixed messages, so a forged value shows nothing.
- **E2e selectors for `/register` change.** The specs in `apps/web/e2e` move to the tab.

## Migration Plan

`/register` keeps working as a redirect. `solune-ui` gets a minor changeset for `Tabs` and the `TextField` reveal. Rollback is a revert of the branch.
