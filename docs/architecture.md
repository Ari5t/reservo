# Reservo: Pet Project Architecture

Dec 3, 2026 · Yaroslav Burianov · updated with closed decisions · scope reduced Dec 11, 2026 · phase 2 replanned Dec 18, 2026

## Current scope

Reduced on 11 Dec 2026 ([ADR 0007](adr/0007-reduce-scope.md)); phase 2 replanned on 18 Dec 2026 ([ADR 0015](adr/0015-separate-business-and-admin-apps.md), [ADR 0016](adr/0016-embeddable-widgets.md), [ADR 0017](adr/0017-staff-roles.md)). This section wins where the rest of the document describes more.

- **Phase 1, booking core (done):** Auth, gateway, Catalog; Booking with the saga, Payments, minimal Notifications (logged email), Solune UI with only the components the booking screens need, `apps/web` with the booking flow and a read-only owner bookings list, English only. Gate: k6, 500 concurrent attempts on one slot = exactly 1 booking.
- **Phase 2, platform admin, business app, widgets:** staff roles (`superadmin`, `admin`, `moderator`) and venue moderation; owner self-sign-up; `apps/admin` for staff and `apps/business` for owners, split out of `apps/web`; owner and admin cancellation with full refund; platform statistics aggregated by the gateway and owner statistics from Booking ([ADR 0019](adr/0019-statistics-without-an-analytics-service.md)); embeddable widgets (anonymous iframe from `/embed`, booking in a popup on Reservo). Gate: a Playwright run from owner sign-up through moderation and an embedded booking to the stats.
- **Phase 3, MCP + RAG:** the MCP server exposes the booking tools and `search_docs`; retrieval runs in the AI service. No in-house agent and no chat model in the runtime.
- **Later, no dates:** two-factor sign-in for staff, staff accounts for a business, walk-in bookings, an analytics service with its own read model, the support agent and chat widget, handoff and the support operator role, natural-language search, Reviews and review analytics, the Ukrainian locale, restaurants and barbershops.

Sections below marked _(later)_ describe deferred work and stay as the target design.

## Overview and goals

Reservo is a microservice platform for booking time-slot services, starting with sports courts, with an AI layer built into real business logic. It is one project instead of several demos: every phase ships on its own and immediately becomes a line in the CV. The first version runs locally; a public deployment comes later.

What the project should prove to an employer:

- **Backend:** NestJS microservices, PostgreSQL with Drizzle, a saga with compensations, outbox, idempotency, double-booking protection at the database level.
- **AI:** RAG, tool calling, an MCP server, natural-language search, evals, working within free-tier limits.
- **Frontend:** Next.js, the in-house Solune UI kit on React Aria Components, documented in Storybook and published to npm, accessibility, i18n (EN + UA).
- **DevOps:** Docker, CI/CD, distributed tracing, load tests.

## Domain and scenarios

The domain model is generic from day one, but niches ship one at a time: **sports courts** (padel, tennis) first, then **restaurants**, then **barbershops**. A new niche should arrive as seed data, RAG documents and small extensions, not as a rewrite of the booking core.

**Generic model:** `Venue` (with a category) → `Resource` (court, table, barber) → `Service` (duration, capacity, price) → `Schedule` + `PricingRule` (peak hours). One booking holds exactly one resource.

**Resource selection is a separate step.** Creating a booking always takes a concrete `resourceId`. For courts the client picks the court. When restaurants arrive, an allocator picks the smallest free table that fits the party from a resource pool and passes its `resourceId` into the same booking path; party size defines the duration. Table combining is out of scope.

Roles: a client books a slot, a venue owner manages venues, services and schedules, platform staff (superadmin, admin, moderator) moderate venues and users, and a support operator takes over conversations the AI agent hands off to a human.

| Role                       | Key scenarios                                                                                                                          |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Client                     | Find a venue and a free slot (including a plain-language query), book, pay, reschedule or cancel, leave a review, message support chat |
| Venue owner                | Create a venue, resources and services, set schedule and peak pricing, see bookings and AI review analytics                            |
| Platform staff             | Approve, reject or suspend venues, block users, create staff, see platform statistics ([ADR 0017](adr/0017-staff-roles.md))            |
| Support operator _(later)_ | Receive a conversation from the agent together with a summary, reply to the client, change a booking manually                          |

The core domain rule: one resource can never have two bookings that overlap in time. An unpaid slot is held for 10 minutes and then released.

## High-level architecture

```mermaid
flowchart TB
  subgraph Clients
    WEB["Web (Next.js)<br/>clients, SSR"]
    BIZ["Business app (Next.js)<br/>owners"]
    ADM["Admin app (Next.js)<br/>platform staff"]
    MCP["Claude (MCP)<br/>npm package"]
    CHAT["Chat widget<br/>talks to the agent"]
  end
  GW["API Gateway (BFF)<br/>JWT, rate limit, OpenAPI, response aggregation"]
  AI["AI service<br/>agent, RAG, search"]
  subgraph Services["NestJS microservices · each owns a PostgreSQL database"]
    AUTH[Auth]
    CAT[Catalog]
    BOOK[Booking]
    PAY[Payments]
    NOTIF[Notifications]
    REV[Reviews]
  end
  BUS["RabbitMQ: event bus<br/>outbox → exchange → inbox"]
  subgraph Infra["Shared infrastructure"]
    PG["PostgreSQL 16 + pgvector"]
    REDIS["Redis: cache, rate limit, BullMQ"]
    OBS["OpenTelemetry + Langfuse"]
  end
  WEB --> GW
  BIZ --> GW
  ADM --> GW
  MCP --> GW
  CHAT --> AI
  AI --> GW
  GW --> Services
  Services <--> BUS
  BUS --> AI
```

Every client, including the AI agent and the MCP server, goes through one API Gateway with the same permissions as the user. Services do not call each other in chains: booking state spreads through events on RabbitMQ.

## Services

Six domain services, an AI service and a gateway. Each service owns its database and never reads another service's data: synchronous calls go over REST or gRPC, asynchronous ones through RabbitMQ events.

| Service           | Responsibility                                                                           | Publishes                                                                                        | Consumes                                                                                                                                                 | Phase                 |
| ----------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| API Gateway (BFF) | Single entry point, JWT validation, rate limiting, response aggregation for the frontend | —                                                                                                | —                                                                                                                                                        | 1                     |
| Auth              | Sign-up, login, JWT + refresh tokens, roles (client, owner, operator, staff), blocking   | `user.registered`, `user.blocked`, `user.unblocked`                                              | —                                                                                                                                                        | 1                     |
| Catalog           | Venues, resources, services, prices, schedules; free-slot calculation                    | `venue.updated`                                                                                  | `booking.held`, `booking.confirmed`, `booking.cancelled`, `booking.expired` (busy-time projection, availability cache), `user.blocked` (venue take-down) | 1                     |
| Booking           | Slot hold, booking lifecycle, saga orchestration                                         | `booking.held`, `booking.confirmed`, `booking.cancelled`, `booking.expired`, `booking.completed` | `payment.succeeded`, `payment.failed`                                                                                                                    | 1                     |
| Payments          | Stripe test mode, Payment Intents, webhooks, refunds                                     | `payment.succeeded`, `payment.failed`, `payment.refunded`                                        | `booking.held`, `booking.expired`, `booking.cancelled` (Intent, cancel, refund)                                                                          | 1                     |
| Notifications     | Email (logged in phase 1); push, templates and reminders later                           | —                                                                                                | `user.registered`, `booking.held`, `booking.confirmed`, `booking.cancelled` (phase 1; more later)                                                        | 1                     |
| AI service        | Support agent, RAG, natural-language search, review classification, evals                | `support.handoff`                                                                                | `venue.updated` (reindexing), `review.created`                                                                                                           | 2 (RAG), later (rest) |
| Reviews           | Post-visit reviews, ratings                                                              | `review.created`                                                                                 | `booking.completed`                                                                                                                                      | Later                 |

The MCP server is not a service in the cluster but a separate npm package: it calls the same API Gateway with the user's token (phase 2).

**Statistics** ([ADR 0019](adr/0019-statistics-without-an-analytics-service.md)): Auth, Catalog, Booking and Payments each count their own tables at `GET /admin/stats`, and the gateway serves the four answers as one; a service that is down leaves its part empty. Booking also answers `GET /owner/stats` for the owner's venues.

## Data

One PostgreSQL 16 instance with a separate database per service and a separate DB user that can only access its own database. Redis holds short-lived data. **ORM: Drizzle in every service** — custom column types for `tstzrange` and `vector`, typed raw SQL for `SKIP LOCKED` and hybrid search; migrations (including the exclusion constraint) live inside each service.

**Double-booking protection in the database itself.** The booking interval is stored as `tstzrange`, and an exclusion constraint rejects two active bookings of the same resource that overlap:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE bookings (
  id           uuid PRIMARY KEY,
  resource_id  uuid NOT NULL,
  user_id      uuid NOT NULL,
  period       tstzrange NOT NULL,
  status       text NOT NULL, -- held | confirmed | cancelled | expired | completed
  hold_expires_at timestamptz,
  idempotency_key text UNIQUE,
  version      int NOT NULL DEFAULT 0,
  cancelled_by text,  -- client | owner | staff; null when a payment failed
  cancel_reason text,
  EXCLUDE USING gist (resource_id WITH =, period WITH &&)
    WHERE (status IN ('held', 'confirmed'))
);
```

Even if the code has a race condition, the second transaction gets error `23P01` and the service returns 409 "slot already taken".

**Outbox.** Every service that publishes events has an `outbox` table (id, type, payload, created_at, published_at). The event is written in the same transaction as the state change. A worker picks batches with `SELECT … FOR UPDATE SKIP LOCKED` and publishes them to RabbitMQ. Consumers store processed ids in an `inbox` table, so redelivery breaks nothing.

**pgvector.** The AI service database holds `documents` and `chunks` with an `embedding vector(N)` column and an HNSW index, where N is the dimension of the chosen embedding model, fixed at setup. Embeddings are cached by content hash; changing the model triggers a background reindex. No separate vector database is needed.

**Redis:**

- slot availability cache (30 s TTL, invalidated by events);
- idempotency responses for POST requests, kept for 24 hours;
- rate limiting on the gateway and a separate limit for AI endpoints;
- BullMQ queues for background AI jobs (indexing, review classification).

## Booking flow

A booking is a saga orchestrated by the Booking service: the slot is held first, and only a successful payment confirms it.

```mermaid
flowchart LR
  REQ["Client request<br/>Idempotency-Key"] --> HOLD["Slot hold<br/>held, 10 min"]
  HOLD --> PAY["Payment<br/>Stripe, webhook"]
  PAY --> PAID{Paid?}
  PAID -- yes --> CONF["Confirmed<br/>booking.confirmed"]
  CONF --> NOTIF["Notifications<br/>email, cache"]
  PAID -- no --> REL["Slot released<br/>cancelled / expired"]
  HOLD -- "10 min unpaid" --> REL
```

1. The client sends `POST /bookings` with an `Idempotency-Key` header. A repeated request with the same key returns the same response instead of creating a second booking.
2. In one transaction, Booking writes a record with status `held` and `hold_expires_at = now() + 10 min`, plus a `booking.held` event into the outbox. If the slot is already taken, the exclusion constraint fails and the client gets 409.
3. On `booking.held`, Payments creates a Stripe Payment Intent; the client pays in the frontend. The result arrives through a Stripe webhook (signature check, deduplication by `event.id`).
4. `payment.succeeded` → Booking sets `confirmed` and publishes `booking.confirmed`; Notifications sends an email, Catalog invalidates its slot cache.

**Compensations:**

- `payment.failed` → booking becomes `cancelled`, the slot is released (the constraint only covers `held` and `confirmed`);
- hold expired → a background worker sets `expired` and cancels the Payment Intent;
- payment arrives after `expired` → automatic refund;
- a confirmed booking is cancelled → `booking.cancelled` → Payments refunds it in full;
- the owner or a superadmin or admin can cancel a booking that has not started, one at a time, and staff can cancel all of a venue's future ones; the event then carries `cancelledBy` and `reason` ([ADR 0018](adr/0018-cancellation-by-venue-or-staff.md)).

## AI layer

The AI layer has no direct access to other services' databases: every action goes through the same API Gateway with the permissions of the user it acts for. All models run through **OpenRouter free variants (`:free`)** behind an in-house `LlmClient` interface (OpenAI-compatible API), so a model or provider can be swapped by configuration. Claude Code is the development tool and is not part of the product's runtime.

| Capability                        | How it works                                                                                                                                                            | Techniques                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Support agent _(later)_           | Answers from venue policies and FAQ, cites sources, calls booking tools; hands the conversation to an operator with a summary when confidence is low or the client asks | RAG, tool calling, streaming (SSE), human handoff                                    |
| Natural-language search _(later)_ | "Court for four on Friday evening near the center" → JSON filter → regular Catalog query                                                                                | Structured outputs, Zod validation                                                   |
| MCP server                        | The same tools available from Claude and other MCP clients                                                                                                              | MCP TypeScript SDK, stdio + Streamable HTTP, OAuth, npm                              |
| Review analytics _(later)_        | Sentiment and topics per review, complaint clusters, weekly summary for the owner, draft replies                                                                        | Background processing in BullMQ, a smaller free model for classification, embeddings |

**Models and limits.** Chat models and embeddings (`nvidia/nemotron-3.5-embed-1b:free` or `-8b:free`) all use `:free` variants. OpenRouter caps them at 20 requests per minute and 50 per day per account (1,000 per day after a one-time $10 credit purchase), and every `:free` call counts, embeddings included. The architecture is built to fit that budget:

- embeddings are sent in batches and cached by content hash;
- eval runs use recorded responses (record/replay), so a rerun without prompt changes costs nothing;
- on 429 the client falls back to another `:free` model, and when the daily cap is reached the UI shows a clear message instead of an error;
- per-user limits on agent conversations.

The budget for a public demo is decided before the first deployment.

**MCP + RAG first.** Until the agent returns, the MCP client (Claude or another) is the agent: it picks the tools and writes the answer. Our runtime only retrieves: `search_docs` returns the top chunks with their sources, and the AI service needs embeddings (or Postgres full-text alone), not a chat model.

**Agent and MCP tools:** `search_venues`, `get_availability`, `create_booking`, `list_my_bookings`, `reschedule_booking`, `cancel_booking`, `get_policy`. Tools that change data first show the client a confirmation card and run only after "Yes".

**RAG pipeline:** documents (venue policies, FAQ, service descriptions) → chunks of 400–800 tokens → embeddings in pgvector. Retrieval is hybrid: vector + Postgres full-text, filtered by `venue_id`. On a `venue.updated` event the venue's documents are reindexed in the background.

**Security and reliability:**

- text from documents and reviews enters the prompt as data, not instructions; tool arguments are schema-validated, and permissions are checked by the service, not the model;
- per-user token and request limits, a maximum number of agent steps per request;
- timeouts, retries, fallback to another model, prompt caching;
- every call traced in Langfuse: prompt, tools, tokens, cost, latency.

## Frontend

Three Next.js apps (App Router) since phase 2 ([ADR 0015](adr/0015-separate-business-and-admin-apps.md)): `apps/web` for clients and the embeddable widgets, `apps/business` for owners, `apps/admin` for platform staff. Each has its own sign-in and cookies; shared session code lives in `packages/web-session`. The text below describes `apps/web` and `apps/business`. All are built on the Solune UI kit (see the next section). Tailwind CSS handles page layout, and its theme reads Solune's design tokens. Domain components (`BookingCard`, `VenueCard`, `ReviewSummary`) live in the app and are composed from Solune primitives.

- **`(public)` route group** — client side: search, venue page (SSR for SEO), slot picker, payment, "My bookings", agent chat widget.
- **`/embed` and `/book`** — the widgets a business puts on its own site with `embed.js`, and the popup they open ([ADR 0016](adr/0016-embeddable-widgets.md)). The page framing a widget must be on the venue's list; the rest of the site cannot be framed.
- **`apps/business`** — for owners: venues, courts, services, prices, schedule, bookings and statistics. The handoff queue and AI review analytics are _(later)_. One role check in a layout; the gateway enforces access.

**Languages:** i18n with `next-intl` from day one; English is the default, Ukrainian the second locale. Dates and times are localized through React Aria and `@internationalized/date`. Code, README, ADRs and commits are in English.

**State and data:** TanStack Query for server state, a typed API client generated from the gateway's OpenAPI, forms with React Hook Form + Zod. Chat streaming uses SSE; booking status after payment updates the same way.

**Quality targets:** Lighthouse ≥ 95 on public pages, full keyboard support in the slot picker and the chat.

## Solune UI

Solune UI (sol + lune: sun and moon, a nod to the light and dark themes) is the in-house UI kit. It is built inside the Reservo monorepo but designed as a standalone library from day one, so it can be published to npm and, if ever needed, moved to its own repository without rewrites. npm package: `solune-ui` (free at the time of writing; claim it with the first working release).

**Scope:** only what Reservo needs — Button, IconButton, Link, Menu, NavTabs, Tabs, AppShell, TextField, TextArea, Select, Checkbox, Switch, ChipGroup, TimeField, DatePicker, DateStrip, Calendar, TimeSlotGrid, Table, Pagination, Stat, EmptyState, Card, Badge, Alert, Tooltip, Dialog, Toast and Skeleton, plus design tokens; ChatMessage and ChatInput _(later)_. MUI is the reference for which parts exist, not a dependency ([ADR 0020](adr/0020-mui-as-reference.md)). New components are added when a screen needs them, not in advance.

**Foundations:**

- React Aria Components as the headless base: accessibility plus ready Calendar, RangeCalendar, DatePicker and TimeField with i18n and time zones;
- styling with CSS Modules and design tokens as CSS variables, light and dark themes; component states through React Aria data attributes (`[data-hovered]`, `[data-selected]`, `[data-focus-visible]`);
- tokens are also exported for Tailwind, so apps that use Tailwind share the same theme; the library itself does not depend on Tailwind;
- build with tsup (or Vite library mode): ESM + type declarations + a compiled CSS file, tree-shakable, `sideEffects` set for CSS;
- versioning and changelog with Changesets, npm publishing from GitHub Actions;
- Storybook as the library's documentation: token pages, usage examples, interaction tests, a11y addon, visual regression tests in CI; deployed to GitHub Pages.

**Boundary rules (they keep the package extractable):**

1. `packages/ui` never imports from `apps/*` or any domain package. Dependencies go one way only: app → UI kit. Enforced with ESLint (`no-restricted-imports` or `eslint-plugin-boundaries`).
2. The package has its own `package.json`, build, tests and Storybook. `react` and `react-dom` are `peerDependencies`.
3. No path aliases that point into an app. Tokens, styles and fonts live inside the package.
4. No domain names or business logic: `TimeSlotGrid`, not `BookingSlotPicker`. Components get data through props and never call the API.
5. Apps import only the package's public entry point (`solune-ui`), never internal files.
6. Every component ships with a story, an interaction test and an a11y check, following one template.
7. Every non-obvious decision (why React Aria, how theming works, versioning policy) gets a short ADR in `docs/adr`.

**Release and extraction:** the first public release (0.x) goes out after phase 1, once the components are proven on real screens. The default is publishing straight from the monorepo. If the library later needs its own issues or contributors, it moves to a separate repository with history preserved (`git subtree split --prefix=packages/ui` or `git filter-repo --subdirectory-filter packages/ui`), and Reservo then installs it from npm by version.

## Infrastructure

Locally everything starts with a single `docker compose up`; the demo runs on one VPS (DigitalOcean or Hetzner) with Docker Compose and Caddy for HTTPS. No Kubernetes at the start: for a portfolio it adds complexity without benefit.

- **Containers:** the services, Postgres + pgvector, Redis, RabbitMQ (with the management UI), Jaeger or Grafana Tempo, Langfuse.
- **CI (GitHub Actions):** lint, typecheck, tests only for changed packages (Turborepo), integration tests with Testcontainers, the AI eval suite (manual trigger or PR label only, with recorded responses), Docker images built and pushed to GHCR.
- **CD:** on merge to `main` — deploy to the VPS over SSH; Storybook — to GitHub Pages; the UI kit and MCP packages — to npm via Changesets.
- **Observability:** OpenTelemetry in every service, one trace from the "Book" click through the gateway, Booking, RabbitMQ and Payments; structured logs (pino) with `traceId`; health checks; Langfuse for AI.
- **Secrets:** `.env` only locally, GitHub Secrets in CI; Stripe keys in test mode only.

## Monorepo structure

One repository on pnpm workspaces + Turborepo: shared types and event contracts live in one place, and CI builds and tests only what changed.

```text
reservo/
├─ apps/
│  ├─ web/                 Next.js: clients + /embed widgets
│  ├─ business/            Next.js: owners
│  └─ admin/               Next.js: platform staff
├─ services/
│  ├─ gateway/             NestJS, BFF + OpenAPI
│  ├─ auth/
│  ├─ catalog/
│  ├─ booking/
│  ├─ payments/
│  ├─ notifications/
│  ├─ reviews/
│  └─ ai/                  agent, RAG, search, evals
├─ packages/
│  ├─ ui/                  Solune UI, published to npm as solune-ui
│  │  ├─ src/
│  │  ├─ .storybook/
│  │  └─ CLAUDE.md         component conventions
│  ├─ contracts/           Zod schemas for events and DTOs
│  ├─ messaging/           outbox, inbox, RabbitMQ client
│  ├─ observability/       OpenTelemetry + pino
│  ├─ api-client/          generated from OpenAPI
│  ├─ web-session/         session code shared by the Next.js apps
│  └─ mcp-server/          published to npm
├─ infra/
│  ├─ docker-compose.yml
│  └─ k6/                  load tests
├─ .changeset/
└─ docs/
   └─ adr/                 architecture decision records
```

Every significant decision (why RabbitMQ and not Kafka, why an exclusion constraint, why pgvector, why Drizzle, why React Aria) gets a short ADR in `docs/adr`. In interviews these are ready answers to "why did you do it this way?".

## Testing and evals

Each level checks its own concern, and everything runs in CI. Numbers from load tests and evals go into the README and the CV.

| Level       | Tool                                                                 | What it checks                                                                                   |
| ----------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Unit        | Jest                                                                 | Slot calculation, booking state transitions, tool argument validation                            |
| Integration | Jest + Testcontainers (Postgres, Redis, RabbitMQ)                    | Exclusion constraint, outbox/inbox, the full saga with success, payment failure and expired hold |
| Contract    | Zod schemas from `packages/contracts`                                | Event producer and consumer agree on one schema                                                  |
| E2E         | Playwright                                                           | Search → slot → Stripe test payment → confirmation                                               |
| Components  | Storybook interaction + a11y                                         | Component states, keyboard, contrast                                                             |
| Load        | k6                                                                   | 500 concurrent attempts to book one slot → exactly 1 success; p95 latency of slot search         |
| AI evals    | Custom runner, manual or PR label, record/replay + Langfuse datasets | See below                                                                                        |

**AI eval suite** — 30–50 cases per capability:

- **RAG:** was the right chunk retrieved (hit rate@5), is the answer grounded in the source (LLM-as-judge), does the agent honestly say "I don't know";
- **Tool calling:** correct tool and arguments chosen, no data changed without confirmation;
- **Natural-language search:** exact match of the JSON filter against the expected one;
- **Security:** a set of prompt injections inside documents and reviews — none may succeed.

CI fails when quality drops below a threshold; thresholds are fixed after the first run.

## Development phases

Two phases, each ending with a working demo, so the project can be shown after the first one. Deferred work is listed as Later.

| Phase               | Scope                                                                                                      | Gate to the next phase                                            |
| ------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 1. Booking core     | Auth, Catalog, Booking, Payments, minimal Notifications; UI kit for the booking screens, Storybook, CI     | k6: 500 concurrent requests on one slot = exactly 1 booking       |
| 2. Admin + business | Staff roles, venue moderation, `apps/admin`, `apps/business`, owner cancel, statistics, embeddable widgets | Playwright: owner sign-up → moderation → embedded booking → stats |
| 3. MCP + RAG        | MCP server (stdio + HTTP, npm), `search_docs` over venue policies, retrieval evals (hit rate@5)            | Package on npm, works in Claude                                   |
| Later               | Support agent and handoff, natural-language search, Reviews and analytics, Ukrainian locale                | —                                                                 |

A phase is done when it is deployed, the README has numbers (latency, test or eval results) and a line is added to the Projects section of the CV. The UI kit is built during phase 1 alongside the core and gets its first public 0.x release when phase 1 ends. Notifications and the dashboard stay minimal in phase 1; Changesets, npm publishing of the UI kit and visual regression come at its end.

## Decisions

All open questions were closed on 3 Dec 2026.

| Topic        | Decision                                                                                         | Why                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Niche        | Sports courts first, then restaurants, then barbershops                                          | Clear resource and slot, peak pricing; the generic model is proven when the next niche arrives as data           |
| Restaurants  | Later, with an allocator that picks the smallest fitting table; no table combining               | Keeps one resource per booking; the core stays unchanged                                                         |
| Project name | Reservo                                                                                          | SlotBook is taken; the name fits every niche                                                                     |
| UI kit       | Solune UI, npm package `solune-ui`                                                               | "Sun and moon"; the original S&M abbreviation is not valid in npm and reads badly in English                     |
| ORM          | Drizzle in every service                                                                         | `tstzrange`, pgvector and `SKIP LOCKED` stay typed instead of hidden in raw queries; Prisma is already in the CV |
| UI base      | React Aria Components                                                                            | Ready, accessible date and time components with i18n — the core of a booking UI                                  |
| Styling      | CSS Modules + CSS variables in Solune; Tailwind for app layout                                   | The library imposes no tooling on consumers; Tailwind still appears in the apps                                  |
| AI runtime   | OpenRouter `:free` only, chat and embeddings; local version first                                | Zero cost; batching, caching and record/replay keep usage within the free cap                                    |
| Dashboard    | Separate `apps/business` and `apps/admin` (ADR 0015; was a route group in `apps/web`)            | Staff screens and sessions stay out of the public site; each app releases on its own                             |
| Widgets      | Anonymous iframe from `/embed`, booking in a popup on Reservo (ADR 0016)                         | No third-party cookies, no CORS on the gateway                                                                   |
| Languages    | Code and docs in English; `next-intl` from day one, English first, Ukrainian later               | International portfolio; i18n is cheaper to build in than to add later                                           |
| Scope        | Booking core, then admin + business apps and widgets, then MCP + RAG; the agent later (ADR 0007) | The project outgrew what one developer can track; an MCP client already acts as the agent                        |

**Still open (not blocking phase 1):**

- [ ] Budget and model choice for a public demo — decide before the first deployment.
- [ ] Check that the Reservo name and domain are free of conflicts before going public.
