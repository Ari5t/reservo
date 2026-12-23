# Proposal

## Why

An owner can list venues and read bookings in `apps/web`, but creating a venue, setting its hours or fixing a rejected one works only through raw gateway calls. Phase 2 needs owners who sign up and run their venues themselves, in an app apart from the public site ([ADR 0015](../../../../docs/adr/0015-separate-business-and-admin-apps.md)).

## What Changes

- **New app `apps/business`** on port 3101 with its own sign-in, its own cookies (`rb_`) and sign-up for owner accounts. Other roles get a page that links to the public site.
- **Venues:** create, edit and archive a venue; see its moderation status and the reason; resubmit after a rejection; see what is still missing before clients can book.
- **Courts, services and prices:** create, edit and archive courts and services; add and remove peak prices.
- **Schedule:** weekly opening hours, closures and special hours for the venue or one court.
- **Bookings:** the read-only list moves here from `apps/web`.
- **BREAKING:** `/dashboard` and its pages leave `apps/web`. An owner who signs in there lands on `/`. The header gets a "For business" link, and pages for players point owners to the business app.
- **Fix in both existing apps' shared session code:** when the session is lost, a submitted form leads to sign-in. Today `apps/web` shows "Something went wrong"; `apps/admin` has its own workaround, which moves into `@reservo/web-session`.

Out of scope: cancelling bookings (`owner-cancel`), statistics (`platform-stats`), widget settings (`embed-widgets`), photos, restoring archived items, and changing a venue's currency or time zone after it is created.

## Capabilities

### New Capabilities

- `business-console`: the owner's app: sign-up and sign-in, venues and their moderation status, courts, services, prices, schedule and the bookings list.

### Modified Capabilities

- `web-dashboard`: retired; its requirements move to `business-console`.
- `web-session`: owners have no home in the web app; the wrong-role page links to the business app; a form submitted after the session is lost leads to sign-in.
- `web-booking`: every page links to the business app.
- `workspace`: `apps/business` joins the layout.

## Impact

- Phase 2 (ADR 0007, ADR 0015). No service, database or gateway route changes: every call already exists in Catalog, Booking, Auth and the gateway.
- `apps/business` (new), `apps/web` (dashboard removed, `BUSINESS_URL`), `apps/admin/src/proxy.ts`, `packages/web-session/src/proxy.ts`.
- `.env.example`: `BUSINESS_PORT` and `BUSINESS_URL`. `apps/web` does not start without `BUSINESS_URL`, so an existing `.env` needs it.
- `README.md`, `apps/web/README.md`, `docs/architecture.md`, ADR 0015.
- No new dependency.
