# Reservo for business

The Next.js app for venue owners: they sign up, set up venues, courts, services, prices and hours, follow moderation and see bookings. It admits `owner` accounts; anyone else gets a page that links to the public site. It is separate from [`apps/web`](../web/README.md) ([ADR 0015](../../docs/adr/0015-separate-business-and-admin-apps.md)): its own port, sign-in and cookies (`rb_at`, `rb_rt`), with the session code shared through [`@reservo/web-session`](../../packages/web-session). All text is in `messages/en.json`.

## Run

Start the stack and the services as the [root README](../../README.md) describes (Auth, Catalog, Booking and the gateway are enough for this app), with the gateway behind the web server:

```bash
GATEWAY_TRUST_PROXY=1 pnpm --filter @reservo/gateway dev
pnpm --filter @reservo/business dev          # http://localhost:3101
```

See [apps/web/README.md](../web/README.md#run) for what `GATEWAY_TRUST_PROXY=1` means.

Create an account on `/register`, or sign in as `owner@reservo.local` with `SEED_OWNER_PASSWORD` from `.env`. A new venue is "In review" until staff approve it in [`apps/admin`](../admin/README.md).

## Pages

| Page                         | Does                                                                                   |
| ---------------------------- | -------------------------------------------------------------------------------------- |
| `/login`, `/register`        | Sign in; create an owner account                                                       |
| `/venues`, `/venues/new`     | The owner's venues with their status; create one                                       |
| `/venues/[venueId]`          | Status and reason, resubmit, what is missing before clients can book, details, archive |
| `/venues/[venueId]/courts`   | Add, rename and archive courts                                                         |
| `/venues/[venueId]/services` | Services and their peak prices                                                         |
| `/venues/[venueId]/schedule` | Weekly opening hours, closures and special hours                                       |
| `/venues/[venueId]/bookings` | Bookings from a date (`?date=YYYY-MM-DD`) in the venue's time zone; cancel one         |
| `/venues/[venueId]/widget`   | Websites that may show the widget, the builder with its preview, the snippet           |
| `/stats`                     | Bookings and revenue of the last 7, 30 or 90 days, in total and by venue               |

Every page of a signed-in owner has the same frame: a side navigation, or a menu on a phone. Screens are built from Solune UI parts (`src/components/solune.tsx`); Tailwind does layout only. Courts, peak prices and closures are added in a dialog. Time fields show the 24-hour clock and send `HH:mm`.

A venue's time zone and currency are chosen once, at creation. New venues offer only currencies with two decimals. Times are the venue's; `00:00` as an end means midnight. Archiving cannot be undone.

No page can be framed (`Content-Security-Policy: frame-ancestors 'none'`) or indexed.

## Environment

The app reads the root `.env` (see `.env.example`), validates these when it starts and exits with a message if one is wrong.

| Variable        | Meaning                                                                      |
| --------------- | ---------------------------------------------------------------------------- |
| `GATEWAY_URL`   | Gateway origin, used by the Next.js server only                              |
| `WEB_URL`       | The public site, linked from the wrong-app page                              |
| `BUSINESS_PORT` | Port of `dev` and `start` (default 3101); the scripts read it from the shell |

## Commands

```bash
pnpm --filter @reservo/business test               # unit tests (Jest)
pnpm --filter @reservo/business test:integration   # builds, then Playwright against a stub gateway
pnpm --filter @reservo/business build
```

The end-to-end tests need Chromium once per machine; the same install serves `solune-ui`:

```bash
pnpm --filter solune-ui exec playwright install chromium
```

Playwright starts a stub gateway (`e2e/stub/server.ts`, in memory, typed by the API client's OpenAPI types, applying the DTOs of `@reservo/contracts`) on port 3390 and `next start` on port 3391.
