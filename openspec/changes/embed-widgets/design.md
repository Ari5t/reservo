# Design

## Context

ADR 0016 fixes the approach: an anonymous iframe, booking in a popup, origins checked both ways. What exists and shapes the details:

- `GET /venues/{id}` answers `404` for a venue that is not active, so it cannot tell which sites may show "temporarily unavailable".
- A page in Next.js cannot set response headers; `src/proxy.ts` runs before every page and can.
- `apps/web` has one root layout with the site header. Its pages set no framing rule today.
- `/login?next=<venue page with a slot>` already shows the booking context, holds the slot right after sign-in, and sends a signed-in person on to `next`.
- Solune themes switch on `data-theme` at the root element, and colors and radii are CSS variables.
- The web app knows the business app's address (`BUSINESS_URL`), and the business app knows the public site's (`WEB_URL`).

## Goals / Non-Goals

**Goals:**

- One booking flow. The widget chooses a slot and hands over.
- Fail closed: when in doubt, the widget is not shown.

**Non-Goals:**

- Caching widget pages. Each view costs a few gateway calls; availability is already cached in Catalog.
- Bookings without an account.

## Decisions

### D1. The list lives in Catalog, behind its own small endpoint

A `text[]` column `embed_origins`, empty by default, written through the existing change path of a venue. `GET /venues/{id}/embed` returns `{ origins }` for a venue of any status. The list is public anyway: the browser sees it in the response header. It stays out of `venueJson`, so no other reader changes.

The contract checks each origin with a strict pattern, not only with `new URL()`: the URL parser accepts `https://a.com;script-src` and `https://*`, and the value ends up in a security header. International names arrive as punycode from the business app.

### D2. The proxy sets the framing rule

For `/embed/*` the proxy reads the list and answers with `frame-ancestors <origins> <business app>`, or `'none'` for an unknown venue, a malformed id or any failure. The business app is allowed only when the list was read, so it can show the preview of a venue without websites. It skips the session refresh: a widget is anonymous. All other paths get `frame-ancestors 'none'` from `next.config.ts`, as in the other two apps.

### D3. Address and layout of a widget page

`/embed/{venueId}/{block}?theme&accent&radius&origin`, plus the picker's own parameters. Every link inside the block keeps the first four. The root layout must drop the site header and set `data-theme`, but layouts get no query, so the proxy passes the validated theme in a request header that the layout reads. A second root layout would mean moving every page into a route group and splitting the error pages.

Accent and radius become a `<style>` with Solune variables, built only from validated values. `accentFits(theme, color)` in `contracts` checks the contrast against the darkest light background or the lightest dark one. That bound also keeps the theme's own text color readable on the accent, so no second color is computed. The business app uses the same function.

### D4. The slot picker is split

The choice of service, court, date and slot becomes its own component with a path to navigate to, and the server code that prepares its data becomes a function. The venue page puts the hold form next to it, the widget a "Book" button. The behavior of the venue page does not change, and its existing tests stay as they are.

### D5. `/book` is a doorway, not a new flow

The widget opens `/book?venue&service&court&date&slot&origin`. The page checks `origin` against the list, notes in `sessionStorage` that this tab came from a widget and from which origin, and replaces itself with `/login?next=<venue page with the slot>`, or with the venue page when there is no slot. Signed-out visitors sign in and get the hold at once; signed-in ones land on the venue page with the slot chosen and press "Book".

It must not hold anything itself. `Lax` cookies come along on a link from any site, so a page that held on `GET` would let any site make holds for a signed-in client.

`sessionStorage` belongs to the tab and survives the redirect to a payment page and back. It is cleared once the return is done.

### D6. The way back: popup to widget to host page

The popup's opener is the iframe, which has Reservo's own origin. On the booking page, once the status is `confirmed` and the note exists, a small client component posts `reservo:booked` to `window.opener` for Reservo's origin and closes the window. The iframe accepts it only from its own origin and from the window it opened, shows the confirmation, and posts the booking id to the host page for the listed origin. The loader accepts messages only from Reservo's origin and from its own iframe, then dispatches the DOM event.

A payment page with a strict `Cross-Origin-Opener-Policy` can cut the link to the opener for good. Then, and when the host page is gone, the popup stays on the confirmed booking with "Back to the site": it closes the window, and if that is refused follows a link to the listed origin. ADR 0016 named the referrer; the origin is what we have checked.

### D7. The loader is one hand-written file

`apps/web/public/embed.js`, plain JavaScript without a build step, wrapped in a function. It finds its tag through `document.currentScript` and Reservo's address through the tag's `src`, so the snippet needs no other setting. It sends `location.origin` as `origin`.

### D8. Business app

A "Widget" section in the venue navigation. The list is a textarea with one website per line, handled by a server action. The builder is a client component whose state produces both the preview address and the snippet; the preview is a plain iframe of a fixed height with the business app as `origin`.

### D9. The phase gate is a separate Playwright project

`apps/web/e2e-stack` with its own config and script `test:stack`, against the running local stack with Stripe in test mode: an owner signs up and creates a bookable venue, a staff member approves it, the owner lists a second origin served by the test, a client books and pays through the popup, and both statistics pages show the booking. It is not part of CI, which has no Stripe keys. It creates new accounts and one venue on every run, named so they can be recognized.

## Risks / Trade-offs

- [A blocked widget is a blank or browser-made error box, not a Reservo message] → that is how `frame-ancestors` works. The builder explains the list, including `www.`.
- [A gateway outage hides all widgets] → fail closed is the safer side; the site itself is down then too.
- [Anyone can read a venue's list, also for a venue in review] → ids are random UUIDs and the answer holds only the owner's websites.
- [An `http` website cannot embed the widget] → only `http://localhost` is allowed, for development.
- [Splitting the slot picker touches the main booking page] → its existing end-to-end tests must pass unchanged.

## Migration Plan

Catalog's migration adds a column with a default. Deploy Catalog, the gateway, then the two apps. Rolling back in reverse leaves an unused column.
