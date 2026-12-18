# Proposal

## Why

Signing in is where the booking journey breaks. A visitor who presses "Book" lands on a bare form that does not say what they were booking, then has to find the slot and press "Book" again. Sign in and sign up are two pages, so switching between them loses the typed email. A signed-in venue owner who opens "My bookings" is sent to the sign-in form while still signed in, because the web app treats the gateway's `403` like a lost session. The reworked flow was mocked up and approved on 17 Dec 2026.

Phase: 1 (follow-up polish after `web-ui-redesign`, before `rag-search`). Services touched: none. Packages and apps: `apps/web`, `packages/ui`.

## What Changes

- **One sign-in page.** `/login` holds both sign in and create account, switched by tabs; the typed email stays when switching. `/register` redirects to `/login?mode=register`, keeping `next`.
- **Booking context.** When sign-in was asked for by "Book", the page shows the venue, court, date, time and price of the chosen slot, and the button says "Sign in and hold slot" or "Create account and hold slot". After signing in or signing up the slot is held at once and the person lands on its payment page. If the slot was taken meanwhile, they land back on the venue page with that choice and a message.
- **Password field** can show and hide the typed password.
- **Already signed in.** Opening `/login` or `/register` with a session goes straight to `next` (or the role's home).
- **Wrong role.** A `403` from the gateway is no longer treated as a lost session. Client pages opened by an owner show that the page is for players, with "Go to dashboard" and "Sign out"; an owner pressing "Book" sees that owner accounts cannot book. Owner pages opened by a client show the mirror message.
- **Role home.** Without `next`, an owner lands on `/dashboard` after signing in; a client on `/`.
- **Kit:** new `Tabs` component; `TextField` gains a show/hide control for passwords.

Out of scope: social sign-in, password reset, email verification, a "remember me" option; any Auth or gateway API change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-session`: sign in and sign up on one page with tabs, booking context, redirect when already signed in, role home, wrong-role pages instead of a sign-in loop.
- `web-booking`: "Book" while signed out holds the slot right after signing in; an owner's "Book" is refused with a message.
- `ui-kit`: `Tabs` joins the component set; `TextField` can reveal a password.

## Impact

- `apps/web`: `app/login`, `app/register`, `components/auth-form.tsx`, a booking-context panel, `server/auth-actions.ts`, `server/booking-actions.ts`, `server/problem.ts` and `server/unwrap.ts` (new `forbidden` outcome), `/bookings` and `/dashboard` pages, `messages/en.json`, unit and e2e tests.
- `packages/ui`: `src/tabs/`, `src/text-field/`, stories, visual baselines, a changeset (minor).
- No service, contract or gateway change.
