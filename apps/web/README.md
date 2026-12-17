# Reservo web

The Next.js 16 app (App Router): clients find a venue, hold a slot, pay with Stripe test mode, follow and cancel bookings; venue owners see their venues and a read-only list of each venue's bookings. It is the only client of the API gateway; the browser talks to Next.js only. Decisions are in [ADR 0011](../../docs/adr/0011-web-app-data-and-session.md). UI components come from [`solune-ui`](../../packages/ui/README.md); styling is Tailwind 4 on the Solune tokens; all text is in `messages/en.json`.

## Run

Start the stack and the services as the [root README](../../README.md) describes, and start the gateway with the web server in front of it:

```bash
GATEWAY_TRUST_PROXY=1 pnpm --filter @reservo/gateway dev
pnpm --filter @reservo/web dev          # http://localhost:3100
```

`GATEWAY_TRUST_PROXY=1` makes the gateway trust the `X-Forwarded-For` the web server sends, so its per-IP rate limit counts visitors. Keep the gateway off the public network then. The web server forwards the last `X-Forwarded-For` hop. `next start` keeps whatever header a client sends, so in production put the web app behind a proxy that sets the header itself (Caddy does by default); exposed directly, a visitor can claim any IP.

The seed client is `client@reservo.local` with `SEED_CLIENT_PASSWORD` from `.env`. The seed owner is `owner@reservo.local` with `SEED_OWNER_PASSWORD`.

## Owner dashboard

Owners get a "Dashboard" link in the header.

| Page                          | Shows                                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `/dashboard`                  | The owner's venues, archived ones marked, each linking to its bookings                                             |
| `/dashboard/venues/[venueId]` | The venue's bookings from a date (`?date=YYYY-MM-DD`, today by default) in the venue's time zone, with "Load more" |

The pages are read-only. A signed-out visitor is sent to sign in; a client gets a `403` page. The role is read from the access token for navigation only (the token is not verified in the web app); the gateway enforces access on every call. `experimental.authInterrupts` in `next.config.ts` enables `forbidden()` for the `403` page.

## Environment

Set in `.env` (see `.env.example`); the web app validates them when it starts and exits with a message if one is wrong.

| Variable                             | Meaning                                                            |
| ------------------------------------ | ------------------------------------------------------------------ |
| `WEB_PORT`                           | Port of `dev` and `start` (default 3100)                           |
| `GATEWAY_URL`                        | Gateway origin, used by the Next.js server only                    |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe test publishable key; anything but `pk_test_...` is refused |

## Commands

```bash
pnpm --filter @reservo/web test               # unit tests (Jest)
pnpm --filter @reservo/web test:integration   # builds, then Playwright against a stub gateway
pnpm --filter @reservo/web build
```

The end-to-end tests need Chromium once per machine; the same install serves `solune-ui`:

```bash
pnpm --filter solune-ui exec playwright install chromium
```

Playwright starts a stub gateway (`e2e/stub/server.ts`, in-memory, typed by the API client's OpenAPI types, with a request log tests read) and `next start` against it. Stripe.js is blocked, so the tests check the payment page up to the Payment Element. Every page also gets an axe check (WCAG 2.1 A and AA).

## Paying by hand (Stripe test mode)

CI cannot pay: it needs your own Stripe test keys.

1. Put `sk_test_...` and the `whsec_...` from `stripe listen --forward-to localhost:3000/payments/webhooks/stripe` in `.env` for the Payments service, and your `pk_test_...` in `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`.
2. Run the services, the gateway with `GATEWAY_TRUST_PROXY=1` and the web app.
3. Sign in, open a venue, pick a slot, press Book. On the payment page pay with `4242 4242 4242 4242`, any future date and any CVC.
4. You land on the booking page, which shows "Confirmed" within a few seconds.
