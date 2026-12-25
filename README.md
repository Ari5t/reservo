# Reservo

Reservo is a booking platform for time-slot services, starting with sports courts (padel, tennis). A client finds a venue, picks a court and a free slot, holds it for 10 minutes and pays; a venue owner manages courts, services, prices and opening hours and sees the bookings. The domain model is generic (`Venue → Resource → Service → Schedule + PricingRule`), so restaurants and barbershops can arrive later as data, not as a rewrite.

It is a portfolio project built to production standards: microservices that own their data, a payment saga with compensations, double-booking protection in the database, an in-house accessible UI kit, and a load test that proves the core rule. The full design is in [docs/architecture.md](docs/architecture.md); every non-obvious decision has a short record in [docs/adr](docs/adr).

## What it shows

- **One court, one booking.** A PostgreSQL exclusion constraint on `tstzrange` rejects overlapping active bookings, so a race in the code still cannot double-book. Measured: 500 concurrent attempts on one slot give exactly 1 booking ([Load test](#load-test)).
- **Saga with compensations.** Hold → Stripe Payment Intent → webhook → confirm; a failed payment cancels, an expired hold releases the slot and cancels the Intent, money that arrives late is refunded.
- **Reliable events.** A transactional outbox in every publishing service, a relay with `FOR UPDATE SKIP LOCKED`, and inbox tables so redelivery changes nothing.
- **Idempotent API.** `POST` requests with the same `Idempotency-Key` get the same response for 24 hours.
- **Solune UI.** An in-house React Aria kit with design tokens, light and dark themes, Storybook, interaction and a11y tests and visual regression, published to npm as [`solune-ui`](packages/ui).

## Architecture

```mermaid
flowchart TB
  WEB["apps/web<br/>Next.js, clients"]
  BUSINESS["apps/business<br/>Next.js, venue owners"]
  ADMIN["apps/admin<br/>Next.js, platform staff"]
  GW["API gateway<br/>JWT, roles, rate limit,<br/>idempotency, OpenAPI"]
  subgraph Services["NestJS services, one PostgreSQL database each"]
    AUTH[Auth]
    CAT[Catalog]
    BOOK[Booking]
    PAY[Payments]
    NOTIF[Notifications]
  end
  BUS["RabbitMQ<br/>outbox → exchange → inbox"]
  STRIPE["Stripe<br/>test mode"]
  REDIS["Redis<br/>cache, rate limit, idempotency"]
  WEB --> GW
  BUSINESS --> GW
  ADMIN --> GW
  GW --> AUTH & CAT & BOOK & PAY
  AUTH & CAT & BOOK & PAY <--> BUS
  BUS --> NOTIF
  PAY <--> STRIPE
  GW --- REDIS
```

- **The gateway is the only entry point.** It checks the access token and the route's roles, rate-limits per IP and per user, replays idempotent responses and publishes one OpenAPI document; the typed client in `packages/api-client` is generated from it.
- **Services never read each other's databases.** Each has its own database and login role. Synchronous calls go over HTTP; state changes spread as events (`user.registered`, `venue.updated`, `booking.*`, `payment.*`) whose Zod schemas live in `packages/contracts`.
- **The web apps' servers are the only gateway clients** ([ADR 0011](docs/adr/0011-web-app-data-and-session.md)). Tokens live in `HttpOnly` cookies; the browser never sees a token or the gateway.

| Service       | Owns                                                                        | Port |
| ------------- | --------------------------------------------------------------------------- | ---- |
| Gateway       | Routing, auth checks, rate limits, idempotency, OpenAPI                     | 3000 |
| Auth          | Users, roles, JWT (EdDSA) and rotating refresh tokens                       | 3001 |
| Catalog       | Venues, courts, services, hours, pricing, free slots, busy-time projection  | 3002 |
| Booking       | Holds, booking lifecycle, the exclusion constraint, hold expiry, saga steps | 3003 |
| Payments      | Stripe Payment Intents, webhooks, cancellations and refunds                 | 3004 |
| Notifications | Emails on booking events (logged in this phase)                             | —    |

## Tech stack

| Area         | Tools                                                                                     |
| ------------ | ----------------------------------------------------------------------------------------- |
| Monorepo     | pnpm workspaces, Turborepo, TypeScript, ESLint, Prettier                                  |
| Backend      | NestJS, Zod, pino                                                                         |
| Data         | PostgreSQL 16 (pgvector image), Drizzle ORM and migrations, Redis                         |
| Messaging    | RabbitMQ, transactional outbox and inbox (`packages/messaging`)                           |
| Payments     | Stripe test mode, `stripe-mock` in tests                                                  |
| Frontend     | Next.js (App Router), Tailwind CSS for layout, `next-intl`                                |
| UI kit       | Solune UI: React Aria Components, CSS Modules, design tokens, tsup, Storybook, Changesets |
| Testing      | Jest (SWC), Testcontainers, Playwright, Storybook interaction and a11y tests, k6          |
| CI           | GitHub Actions: affected-only lint, typecheck and tests, visual regression, npm release   |
| AI (phase 3) | MCP TypeScript SDK, pgvector, OpenRouter `:free` embeddings only                          |
| Process      | OpenSpec (proposal → tasks → implementation → archive), ADRs                              |

## Status and plans

The order of work is in [openspec/roadmap.md](openspec/roadmap.md).

- **Phase 1, booking core: done.** Auth, gateway, Catalog, Booking, Payments, Notifications, Solune UI on npm, the web booking flow, a read-only owner bookings list, and the k6 gate.
- **Phase 2, platform admin, business app, widgets: done.** Staff roles and venue moderation, the admin and business apps, cancellation by the venue, statistics and embeddable widgets. The gate run is described below.
  - Staff roles (`superadmin`, `admin`, `moderator`) and venue moderation: owners sign up themselves, new venues wait for approval, staff can suspend venues and block users ([ADR 0017](docs/adr/0017-staff-roles.md)).
  - Separate apps: `apps/business` for owners (venues, courts, pricing, schedules, bookings, cancellation with full refund) and `apps/admin` for staff ([ADR 0015](docs/adr/0015-separate-business-and-admin-apps.md)).
  - Statistics for the platform and for each owner: bookings, revenue, refunds, moderation queue, top venues.
  - Embeddable widgets: a business pastes one script tag and gets booking on its own site; the widget is an anonymous iframe and payment happens in a popup on Reservo ([ADR 0016](docs/adr/0016-embeddable-widgets.md)).
  - Gate: one Playwright run from owner sign-up through moderation and an embedded booking to the stats.
- **Phase 3, MCP + RAG.** An MCP server published to npm with the booking tools and `search_docs`, and hybrid retrieval (pgvector + full-text) over venue policies with hit rate@5 evals.
- **Later.** A support agent with handoff, natural-language search, reviews and their analytics, two-factor sign-in for staff, the Ukrainian locale, restaurants and barbershops.

## Embeddable widgets

A venue's owner lists their websites on the "Widget" page of the business app, chooses a block and a look there, and pastes the snippet into a page:

```html
<script
  src="https://reservo.example/embed.js"
  data-venue="VENUE_ID"
  data-block="booking"
  data-theme="light"
  data-radius="soft"
></script>
```

`data-block` is `booking`, `availability` or `button`; `data-accent="#rrggbb"` is optional. The widget appears after the tag and sizes itself. Sign-in and payment happen in a popup on Reservo; when a booking made there is confirmed, the widget's iframe dispatches a bubbling `reservo:booked` event:

```js
document.addEventListener('reservo:booked', (event) => console.log(event.detail.bookingId));
```

The phase gate runs the whole path on a running local stack with Stripe in test mode, from owner sign-up through moderation and an embedded booking to both statistics pages. It is not part of CI, and every run leaves new `tmp-` accounts and one venue behind:

```bash
# after each service's db:migrate
pnpm --filter @reservo/web test:stack
```

Start all services, the three web apps and `stripe listen` first, as described below.

## Running locally

Every service runs as a host process; Postgres, Redis and RabbitMQ run in Docker. Start with Prerequisites and Setup, then each service as its section below describes (start Notifications before seeding Auth, so it sees the seeded users). The web, business and admin apps have their own guides in [apps/web/README.md](apps/web/README.md), [apps/business/README.md](apps/business/README.md) and [apps/admin/README.md](apps/admin/README.md).

### Prerequisites

- Node.js 24 (see `.nvmrc`)
- pnpm through Corepack: `corepack enable` (the version is pinned in `package.json`)
- Docker with Compose v2

### Setup

```bash
corepack enable
pnpm install
cp .env.example .env
pnpm infra:up
```

`.env` is gitignored. The values in `.env.example` are for a local stack only.

### Commands

Run from the repository root.

| Command                 | What it does                                                |
| ----------------------- | ----------------------------------------------------------- |
| `pnpm lint`             | ESLint in every workspace                                   |
| `pnpm typecheck`        | `tsc` in every workspace                                    |
| `pnpm test`             | Unit tests in every workspace (no Docker needed)            |
| `pnpm test:integration` | Integration tests; they start their own containers (Docker) |
| `pnpm build`            | Builds workspaces that define a build                       |
| `pnpm format`           | Formats the repository with Prettier                        |
| `pnpm format:check`     | Fails on unformatted files                                  |
| `pnpm infra:up`         | Starts Postgres, Redis and RabbitMQ and waits until healthy |
| `pnpm infra:down`       | Stops the stack, keeps data                                 |
| `pnpm infra:reset`      | Stops the stack and deletes its volumes                     |

To run a task in one workspace: `pnpm --filter @reservo/booking test`.

### Local infrastructure

`pnpm infra:up` starts:

- PostgreSQL 16 with pgvector on `127.0.0.1:5432`. Each service with a database (`auth`, `catalog`, `booking`, `payments`, `notifications`, `reviews`, `ai`) gets its own database and login role, and a role cannot connect to another service's database.
- Redis on `127.0.0.1:6379`.
- RabbitMQ on `127.0.0.1:5672`, management UI at <http://localhost:15672>.

The database init script runs only on an empty volume. After changing `infra/postgres/init/`, run `pnpm infra:reset && pnpm infra:up`. To check isolation by hand: `sh infra/scripts/check-db-isolation.sh`.

### Auth service

Sign-up, login, password change, rotating refresh tokens with reuse detection, logout, `GET /auth/me`, staff accounts and user blocking. Design notes are in [ADR 0002](docs/adr/0002-auth-tokens.md), [ADR 0003](docs/adr/0003-outbox-relay.md) and [ADR 0017](docs/adr/0017-staff-roles.md).

First run, after the setup above:

```bash
pnpm --filter @reservo/auth keys:generate
```

Paste the two printed lines into `.env`, replacing the empty `AUTH_JWT_*` entries. Then:

```bash
pnpm build
pnpm --filter @reservo/auth db:migrate
pnpm --filter @reservo/auth db:seed
pnpm --filter @reservo/auth dev
```

The service listens on `http://localhost:3001`. The seed creates `client@reservo.local`, `owner@reservo.local`, `operator@reservo.local` and `superadmin@reservo.local`, with passwords from the `SEED_*_PASSWORD` variables in `.env`.

| Endpoint                           | Body or query                             | Result                                                      |
| ---------------------------------- | ----------------------------------------- | ----------------------------------------------------------- |
| `POST /auth/register`              | `{ email, password, accountType? }`       | `201` user; `accountType` is `client` (default) or `owner`  |
| `POST /auth/login`                 | `{ email, password }`                     | `200` `{ accessToken, refreshToken, tokenType, expiresIn }` |
| `POST /auth/change-password`       | `{ email, currentPassword, newPassword }` | `200` new pair; every earlier session ends                  |
| `POST /auth/refresh`               | `{ refreshToken }`                        | `200` new pair; reusing an old token revokes its family     |
| `POST /auth/logout`                | `{ refreshToken }`                        | `204`                                                       |
| `GET /auth/me`                     | `Authorization: Bearer`                   | `200` current user                                          |
| `POST /admin/staff`                | `{ email, password, role }`               | `201` staff account with a temporary password               |
| `GET /admin/staff`                 |                                           | `200` `{ items }`                                           |
| `POST /admin/staff/:id/deactivate` |                                           | `200` staff account                                         |
| `GET /admin/users`                 | `id`, `role`, `email`, `limit`, `cursor`  | `200` `{ items, nextCursor }` of non-staff accounts         |
| `POST /admin/users/:id/block`      |                                           | `200` user                                                  |
| `POST /admin/users/:id/unblock`    |                                           | `200` user                                                  |

The `/admin/*` endpoints need a `superadmin` or `admin` token, except `GET /admin/stats`, which also takes a `moderator`. A superadmin creates admins and moderators, an admin creates moderators. A blocked or deactivated account gets `403` `account-blocked` at login; a temporary password gets `403` `password-change-required` until it is changed.

Each client or owner registration publishes `user.registered` to the `reservo.events` exchange in RabbitMQ; blocking and unblocking publish `user.blocked` and `user.unblocked`.

After changing `services/auth/src/db/schema.ts`, generate a migration with `pnpm --filter @reservo/auth db:generate` and commit the SQL file.

### Catalog service

Venues, courts, services, opening hours, exceptions and peak pricing, plus free slots with a price each. Design notes are in [ADR 0005](docs/adr/0005-slot-calculation.md) and [ADR 0006](docs/adr/0006-busy-time-projection.md).

With Auth running and seeded (above):

```bash
pnpm --filter @reservo/catalog db:migrate
pnpm --filter @reservo/catalog db:seed
pnpm --filter @reservo/catalog dev
```

The service listens on `http://localhost:3002`. The seed logs in to Auth as `owner@reservo.local` and creates three venues owned by that user: Padel Club Lisboa and Lisbon Tennis Centre (`Europe/Lisbon`, EUR) and Kyiv Padel Arena (`Europe/Kyiv`, UAH). Running it again changes nothing.

| Endpoint                                                                              | Access                       | Result                                                        |
| ------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------- |
| `GET /venues?category=&limit=&cursor=`                                                | public                       | `200` a page of active venues                                 |
| `GET /venues/:venueId`                                                                | public                       | `200` venue with courts, services, hours, exceptions, prices  |
| `GET /venues/:venueId/availability?serviceId=&from=&to=&resourceId=`                  | public                       | `200` free slots in the venue's time zone, at most 14 days    |
| `GET /owner/venues`, `GET /owner/venues/:venueId`                                     | owner                        | `200` your venues, archived ones included                     |
| `POST /venues`, `PATCH /venues/:venueId`, `POST …/archive`                            | owner                        | create, update, archive a venue                               |
| `…/resources`, `…/services`, `PUT …/opening-hours`, `…/exceptions`, `…/pricing-rules` | owner                        | manage what belongs to a venue                                |
| `GET /venues/:venueId/embed`, `PUT /venues/:venueId/embed`                            | public, owner                | the websites that may embed the venue                         |
| `POST /venues/:venueId/resubmit`                                                      | owner                        | send a rejected venue back for review                         |
| `GET /admin/venues?status=&limit=&cursor=`, `GET /admin/venues/:venueId`              | superadmin, admin, moderator | `200` venues of any status, oldest first                      |
| `POST /admin/venues/:venueId/approve`, `POST /admin/venues/:venueId/reject`           | superadmin, admin, moderator | decide on a pending venue; reject takes `{ reason }`          |
| `POST /admin/venues/:venueId/suspend`, `POST /admin/venues/:venueId/restore`          | superadmin, admin            | take an active venue down with `{ reason }`, or bring it back |

A venue has a status: `pending`, `active`, `rejected` or `suspended`. New venues are `pending` and become public when staff approve them; only `active` venues are listed, readable and bookable. Seeded venues are `active`. When an owner is blocked, their active venues are suspended and pending ones rejected with the reason `owner_blocked` (queue `catalog.user-events`, invalid messages go to `catalog.user-events.dlq`).

Prices are integers in minor units (cents, kopiyky). Every change to a venue, by its owner, by staff or through a block, publishes `venue.updated`. Catalog keeps its own record of booked time from `booking.*` events on the `catalog.booking-events` queue; invalid messages go to `catalog.booking-events.dlq`. Availability is cached in Redis for 30 seconds and invalidated by those events, by owner changes and by status changes.

Example, with the seeded Lisbon padel club:

```bash
VENUE=0b6c3f0e-5d1a-4c55-9b0e-000000000001
SERVICE=$(curl -s localhost:3002/venues/$VENUE | jq -r '.services[0].id')
curl -s "localhost:3002/venues/$VENUE/availability?serviceId=$SERVICE&from=$(date +%F)&to=$(date +%F)" | jq '.slots[:3]'
```

After changing `services/catalog/src/db/schema.ts`, generate a migration with `pnpm --filter @reservo/catalog db:generate` and commit the SQL file.

### Booking service

Holds a slot for 10 minutes, keeps one court from ever having two overlapping bookings, and publishes `booking.held`, `booking.cancelled` and `booking.expired` through the outbox. It confirms a booking when `payment.succeeded` arrives and cancels it on `payment.failed` (queue `booking.payment-events`). Design notes are in [ADR 0008](docs/adr/0008-booking-slot-validation.md).

With Auth, Catalog and RabbitMQ running (above):

```bash
pnpm --filter @reservo/booking db:migrate
pnpm --filter @reservo/booking dev
```

The service listens on `http://localhost:3003` and reads `BOOKING_PORT`, `BOOKING_DATABASE_URL`, `RABBITMQ_URL`, `CATALOG_URL` and `AUTH_JWT_PUBLIC_KEY` from `.env`. All routes need a `client` token; call them through the gateway.

| Endpoint                    | Result                                                                                                   |
| --------------------------- | -------------------------------------------------------------------------------------------------------- |
| `POST /bookings`            | `201` held booking. Body `{ venueId, serviceId, resourceId, startsAt }` and a required `Idempotency-Key` |
| `GET /bookings`             | `200` your bookings, newest first (`limit` 1–50, `cursor`)                                               |
| `GET /bookings/:id`         | `200` one of your bookings                                                                               |
| `POST /bookings/:id/cancel` | `200` cancelled booking; `409` if the hold already expired                                               |

A taken slot is `409` with problem type `slot-unavailable`; unknown venue or service is `422`; Catalog not answering is `503`. A worker expires overdue holds every 10 seconds.

After changing `services/booking/src/db/schema.ts`, generate a migration with `pnpm --filter @reservo/booking db:generate` and commit the SQL file.

### Payments service

Takes the money for held bookings through Stripe **test mode**: it creates a Payment Intent when a booking is held, learns the result from Stripe's webhook, and publishes `payment.succeeded`, `payment.failed` or `payment.refunded`. It also cancels the Intent when a hold expires unpaid and refunds in full when money arrives for a booking that is gone. Design notes are in [ADR 0009](docs/adr/0009-payments-saga.md).

```bash
pnpm --filter @reservo/payments db:migrate
pnpm --filter @reservo/booking db:migrate     # Booking's new inbox table
pnpm --filter @reservo/payments dev
```

The service listens on `http://localhost:3004` and reads `PAYMENTS_PORT`, `PAYMENTS_DATABASE_URL`, `RABBITMQ_URL`, `AUTH_JWT_PUBLIC_KEY`, `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` from `.env`. It refuses to start with a key that does not start with `sk_test_`.

| Endpoint                         | Access | Result                                                                                                |
| -------------------------------- | ------ | ----------------------------------------------------------------------------------------------------- |
| `GET /payments?bookingId=`       | client | `200` your payment, with `clientSecret` while `pending`; `404` until the Intent exists (poll)         |
| `POST /payments/webhooks/stripe` | public | Stripe only: `400` without a valid `Stripe-Signature`; the gateway forwards that header on this route |

**Manual run with Stripe test mode.** This needs your own Stripe account and the [Stripe CLI](https://stripe.com/docs/stripe-cli); no real key belongs in the repository.

1. Put your test secret key in `.env` as `STRIPE_SECRET_KEY=sk_test_...`.
2. Start Auth, Catalog, Booking, Payments and the gateway, then forward webhooks: `stripe listen --events payment_intent.succeeded,payment_intent.payment_failed --forward-to localhost:3000/payments/webhooks/stripe`. The Stripe CLI requires `--events`; these are the two types Payments handles (any other type is answered 200 and ignored).
3. Put the `whsec_...` secret it prints in `.env` as `STRIPE_WEBHOOK_SECRET`, and restart Payments.
4. Hold a slot (`POST /bookings` through the gateway), then read the payment: `GET /payments?bookingId=<id>` gives the Intent's `clientSecret` and, in the Stripe dashboard, its id.
5. Pay it: `stripe payment_intents confirm <intent id> --payment-method pm_card_visa`. The booking becomes `confirmed`. With `pm_card_chargeCustomerFail` it is `cancelled` and the slot is free again.

Automated tests never call Stripe: they use an in-memory stub and `stripe/stripe-mock` (needs Docker).

After changing `services/payments/src/db/schema.ts`, generate a migration with `pnpm --filter @reservo/payments db:generate` and commit the SQL file.

### Notifications service

Tells clients by email when a booking is confirmed or cancelled. In phase 1 an email is "sent" by storing it in the `emails` table and writing it to the service log (`email sent`, with recipient, subject and body). It has no HTTP port: it consumes `user.registered`, `booking.held`, `booking.confirmed` and `booking.cancelled` on the `notifications.events` queue (invalid messages go to `notifications.events.dlq`) and reads the venue's name and time zone from Catalog.

```bash
pnpm --filter @reservo/notifications db:migrate
pnpm --filter @reservo/notifications dev
```

It reads `NOTIFICATIONS_DATABASE_URL`, `RABBITMQ_URL` and `CATALOG_URL` from `.env`. **Start it before seeding Auth:** it learns a user's address from `user.registered`, so users registered earlier get no email (a warning names the booking). To see an email, hold and pay for a slot as above; the confirmation appears in this service's log.

After changing `services/notifications/src/db/schema.ts`, generate a migration with `pnpm --filter @reservo/notifications db:generate` and commit the SQL file.

### API gateway

The single public entry point (port 3000). It forwards the routes listed in `services/gateway/src/routes.ts` and answers everything else with `404`. Along the way it:

- checks the access token and the route's roles (`401`, `403`);
- rate-limits per IP and per user in Redis (`429` with `Retry-After`);
- replays `POST` responses for a repeated `Idempotency-Key` for 24 hours, and forwards the key to the upstream on idempotent routes;
- returns every error as `application/problem+json` with a `requestId`.

Design notes are in [ADR 0004](docs/adr/0004-api-gateway.md). Its clients are the servers of the three web apps, not browsers; run the gateway with `GATEWAY_TRUST_PROXY=1` behind them (see [apps/web/README.md](apps/web/README.md)).

With Auth, Catalog, Booking and Payments running (above), start Redis (`pnpm infra:up` already did) and the gateway:

```bash
pnpm --filter @reservo/gateway dev
curl -s localhost:3000/auth/me            # 401 problem+json
curl -s localhost:3000/openapi.json       # the whole public API
```

The gateway reads `AUTH_JWT_PUBLIC_KEY`, `AUTH_URL`, `CATALOG_URL`, `BOOKING_URL`, `PAYMENTS_URL`, `REDIS_URL` and the `GATEWAY_*`, `UPSTREAM_*` (timeout, requests in flight per upstream) and `RATE_LIMIT_*` variables from `.env` (see `.env.example`).

**Adding a route:**

1. Add an entry to `routes.ts` with its method, path, upstream, `access` (`'public'` or a list of roles), `idempotent` (never on routes that return credentials) and Zod schemas from `packages/contracts`.
2. For a new service, add its upstream URL to the config.
3. Regenerate the OpenAPI document and the client types:

```bash
pnpm --filter @reservo/gateway openapi          # writes packages/api-client/openapi.json
pnpm --filter @reservo/api-client build
```

A gateway test fails if the committed `openapi.json` is stale.

**Client:** `createApiClient({ baseUrl, getAccessToken })` from `@reservo/api-client` returns a client typed by that document: `api.GET('/auth/me')` gives `{ data, error }`, and `error` is the problem body.

### Load test

The phase 1 gate: 500 clients try to hold one free slot at the same moment through the gateway, each with their own account and `Idempotency-Key`. The run passes only if exactly one gets `201` and the other 499 get `409 slot-unavailable`. A second scenario measures the p95 latency of slot search (`GET /venues/:venueId/availability`, 50 requests a second for 30 seconds). Design notes are in [ADR 0012](docs/adr/0012-load-test.md).

k6 runs from a Docker image, so nothing is installed. Start Postgres, Redis and RabbitMQ (`pnpm infra:up`), then Auth, Catalog and Booking as in their sections above (migrated and seeded), and the gateway with its rate limits raised for this process only (one k6 container is one IP):

```bash
pnpm build
RATE_LIMIT_IP_MAX=1000000 RATE_LIMIT_USER_MAX=1000000 pnpm --filter @reservo/gateway start
pnpm load:test        # needs LOAD_TEST_PASSWORD in .env (see .env.example)
```

The first run registers `loadtest-001…500@reservo.local`; later runs reuse them. The run picks the first free slot from tomorrow, cancels the winning hold at the end and writes `infra/k6/results/summary.json` (gitignored). Set `BASE_URL` to test another gateway (default `http://host.docker.internal:3000`). The exit code is 0 only when every threshold passes.

In CI, run the **Load test** workflow by hand or label a pull request `load-test`.

Measured on an Apple M1 (8 cores, 8 GB), all services as host processes and Postgres, Redis and RabbitMQ in Docker Desktop:

| Measure                             | Result                               |
| ----------------------------------- | ------------------------------------ |
| Attempts on one slot                | 500                                  |
| `201` held / `409 slot-unavailable` | 1 / 499                              |
| Any other status                    | 0                                    |
| Attempt latency p50 / p95 / max     | 789 ms / 871 ms / 944 ms             |
| Slot search p95 at 50 req/s         | 16 ms (threshold 250 ms), 0 failures |

## Layout

```text
apps/web               Next.js client app: search, slot picker, payment, My bookings (see apps/web/README.md)
apps/admin             Next.js staff app: venue moderation, user blocking, staff accounts (see apps/admin/README.md)
apps/business          Next.js owner app: venues, courts, prices, schedule, bookings (see apps/business/README.md)
services/*             NestJS services (auth, catalog, booking, payments, notifications and gateway implemented, others shells)
packages/ui            Solune UI, published as solune-ui
packages/web-session   sign-in session shared by the Next.js apps: gateway client, refresh proxy, cookies
packages/*             contracts, messaging, observability, api-client, mcp-server (shell)
packages/tsconfig      shared TypeScript presets
packages/eslint-config shared ESLint config, including the solune-ui import boundary
packages/jest-config   shared Jest preset (SWC)
infra/                 Docker Compose stack, scripts and the k6 load test (infra/k6)
openspec/              specs and changes
```

## Workflow

All work goes through OpenSpec: propose a change, apply it, archive it. One change per branch; the archive commit lands in the same pull request. CI runs format, lint, typecheck and tests on every pull request (affected workspaces only) and on `main`, plus a smoke test of the local stack.
