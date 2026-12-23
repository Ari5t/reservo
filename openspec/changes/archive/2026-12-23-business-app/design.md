# Design

## Context

See `proposal.md` for the motivation and [ADR 0015](../../../../docs/adr/0015-separate-business-and-admin-apps.md) for the split into apps. What shapes the approach:

- Every call exists: Catalog's owner routes, `/auth/register` with `accountType`, and the owner's bookings list. Catalog validates every body and checks ownership; the DTOs are exported by `@reservo/contracts`.
- `apps/admin` is the model: configuration, session wiring, `forbidden()` in a group layout, server actions with `useActionState`, `refusal()`, dialogs, a typed stub gateway for Playwright.
- `PATCH /venues/{id}` and `PATCH` on a resource replace `attributes` as a whole. The seed stores `city` on venues, `surface` and `indoor` on courts.
- A service keeps its links to archived courts, but Catalog refuses a body that names one.
- Peak prices and exceptions can only be added and deleted. Nothing can be un-archived.
- `formatMoney` divides by 100 in every app. This holds only for currencies with two decimals, and until now the seed was the only source of currencies.
- `createSessionProxy` answers a signed-out server action with a redirect to `/login`. The browser cannot read that as an action's answer, so `apps/web` ends on its error page. The actions already redirect correctly when they get to run.

## Goals / Non-Goals

**Goals:**

- The lost-session rule lives once, in `@reservo/web-session`.
- What an owner typed survives every refusal.

**Non-Goals:**

- Changes to services, the gateway or the database.
- New Solune components. `TextField` with `type="time"` and `type="date"`, `Select`, `Checkbox`, `Dialog`, `Badge` and `Calendar` cover the forms.
- Autosave, drafts and a setup wizard.

## Decisions

### D1. Pages

| Page                                                                     | Content                                                                  |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| `/login`, `/register`                                                    | One form component with a mode, linking to each other and keeping `next` |
| `/venues`, `/venues/new`                                                 | List and creation; `/` redirects to `/venues`                            |
| `/venues/[venueId]`                                                      | Status and reason, resubmit, what is missing, details, archive           |
| `/venues/[venueId]/courts`                                               | Courts                                                                   |
| `/venues/[venueId]/services`, `…/services/new`, `…/services/[serviceId]` | List; creation; edit and peak prices                                     |
| `/venues/[venueId]/schedule`                                             | Opening hours, exceptions                                                |
| `/venues/[venueId]/bookings`                                             | The list moved from `apps/web`                                           |

`venues/[venueId]/layout.tsx` shows the name, the status and links to the sections. All pages read `GET /owner/venues/{id}` through one `cache()`d call, which returns everything but the bookings.

All pages except the two sign-in pages sit in a `(console)` group, whose layout calls `forbidden()` for any role but `owner`.

**Alternative:** one long venue page. Rejected: a refusal in one of eight forms would be far from where the person is looking.

### D2. The proxy lets server actions run

`createSessionProxy` stops redirecting a `POST` with a `next-action` header. The token refresh still runs first. The action then calls the gateway without a token, gets `401` and redirects to sign-in itself, as every action in both apps already does. `apps/admin/src/proxy.ts` loses its workaround.

This removes no protection: the redirect was navigation, and the gateway checks every call.

### D3. Changes to a venue

Each form is a server action that parses the fields, checks them with the DTO from `@reservo/contracts`, calls the gateway and answers a small state: field errors, a refusal, and the typed values. `refusal()` follows the admin app: a lost session goes to sign-in, `409` and `404` read the page again, `unavailable` keeps the form.

- **Attributes** are merged on the server: the action reads the venue, replaces only the keys its form owns (`city`; `surface` and `indoor`), drops a key left empty, and sends the result.
- **Service courts:** the form offers active courts only and preselects the active ones among the service's courts, so an archived court drops out on the next save.
- **Creates** (venue, court, service, exception, peak price) carry an `Idempotency-Key` made with the form and renewed after every answer. A double submit repeats it; a corrected form does not.

Two people editing one venue at the same time is not handled: an account has one owner, and staff do not edit.

### D4. Money

`parseMoney` turns typed text into minor units without floating point: up to two decimals, a dot or a comma, nothing else. It has a unit test together with `formatMoney`.

A new venue chooses from a short list of two-decimal currencies: EUR, UAH, USD, GBP, PLN, CZK, CHF. So the division by 100 stays right in every app. Catalog still accepts any currency through the API; the marked shortcut in `formatMoney` stays.

### D5. Currency and time zone are set once

Changing the currency would turn 2800 cents into 2800 of something else, in every service and peak price. Changing the time zone would move all opening hours against existing bookings. The API allows both, but the app offers them only at creation and says so. A wrong choice means archiving the venue and creating another.

The time zone list comes from the server (`Intl.supportedValuesOf`). The browser's zone is preselected, and added when the list lacks it, because runtimes disagree on names such as `Europe/Kyiv`.

### D6. The week is one form

Opening hours are React state, a list of intervals per weekday, sent to the action as an object and checked with `openingHoursDto`. Errors are mapped to their weekday. An end of `00:00` in the time field means midnight and is sent as `24:00`; the field says so. Removing an interval moves the focus to that day's "Add hours". The exception form uses the same interval rows.

**Alternative:** save each day separately. Rejected: the API replaces the whole week, so two open days would overwrite each other.

### D7. Boilerplate stays copied

ADR 0015 left this decision to the third app. The files that are identical in all three are five (`globals.css`, the locale provider, `instrumentation.ts`, the `next-intl` request setup, `error.tsx`), about 110 lines without logic. A package for them needs its own build, a client boundary, `next-intl` and Tailwind source paths, which is more to maintain than the copies. They stay copied. `resolveFromDate`, `startOfLocalDay` and the date control move out of `apps/web`, because only the dashboard used them.

### D8. What the public site keeps

An owner can still sign in to `apps/web` and browse. `homeFor` disappears, `/dashboard` answers `404` without a redirect (nothing is deployed, so no bookmarks exist), and `BUSINESS_URL` is a required variable, checked at start.

### D9. Tests and ports

`BUSINESS_PORT` is 3101. Playwright uses 3390 for the stub, 3391 for the app and 3399 for the configuration test. The stub is typed by the generated client, keeps venues in memory, applies the DTOs of `@reservo/contracts` to every body and answers `409` for overlapping prices and repeated exceptions, so the forms are tested against real refusals. `next.config.ts` forbids framing, as in the admin app.

## Risks / Trade-offs

- [The change is large] → the tasks are grouped so that each group is a working commit; no service changes.
- [The shared proxy changes for two finished apps] → unit tests, a new end-to-end test in `apps/web`, and the existing one in `apps/admin` stays unchanged.
- [An owner renames an approved venue to something else] → already allowed by `venue-moderation`; staff can suspend it.
- [Archiving is final] → a confirmation says so.
- [An existing `.env` lacks `BUSINESS_URL`] → the web app stops with a message that names it.
- [A local owner account is signed in to both apps] → the cookie prefixes `rs_` and `rb_` keep the sessions apart.
