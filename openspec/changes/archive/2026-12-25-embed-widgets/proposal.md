# Proposal

## Why

Phase 2 (ADR 0007). A business wants to take bookings on its own website, not only through Reservo's search. ADR 0016 decided how: an anonymous iframe from `apps/web` with the booking itself in a popup on Reservo. This change builds it, and with it the last piece of the phase 2 gate.

## What Changes

- An owner lists the websites that may show their venue's widget, and copies a snippet from a builder with a live preview in the business app.
- `embed.js` puts the widget on the owner's page. Three blocks: `booking` (service, court, date, slots), `availability` (the next free slots) and `button`.
- Choosing a slot opens Reservo in a popup, where the existing flow takes over: sign in, hold, pay. After confirmation the popup closes, the widget says so, and the owner's page gets a `reservo:booked` event.
- The owner picks light or dark, an accent color and a corner style.
- Only listed websites can show the widget. Every other page of the public site can no longer be framed at all.
- A Playwright run of the whole phase 2 path against the real local stack, started by hand.

Out of scope: guest checkout, wildcard domains, logos, custom fonts and texts, a language setting (there is only English), several venues in one widget, widget statistics, and caching of the widget pages.

## Capabilities

### New Capabilities

- `embed-widgets`: the loader, the three blocks, where they may be shown, how they look, and booking through the popup.

### Modified Capabilities

- `venue-catalog`: a venue has a list of websites that may embed it.
- `api-gateway`: two routes for that list.
- `business-console`: a "Widget" page per venue with the list, the builder and the snippet.
- `web-booking`: pages of the public site cannot be framed.

## Impact

- **Services:** Catalog (migration with one column, two endpoints), Gateway (routes, OpenAPI document).
- **Packages:** `contracts`, and `api-client` regenerated.
- **Apps:** `web` (embed pages, `/book`, `embed.js`, proxy, root layout, slot picker split), `business` (the widget page).
- **Docs:** an update to ADR 0016, `docs/architecture.md`, a README section on the widget and the gate run.
- **Dependencies:** none added.
