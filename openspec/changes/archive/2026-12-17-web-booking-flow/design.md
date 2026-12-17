# Design

## Context

Facts this design builds on:

- **Gateway:** listens on `:3000` and does not enable CORS. It rate-limits per IP, and per user when the request has a token. It trusts `X-Forwarded-For` only when `GATEWAY_TRUST_PROXY` > 0. Its OpenAPI document drives `@reservo/api-client`, a typed `openapi-fetch` client that takes `getAccessToken` and a custom `fetch`.
- **Auth API:**
  - Login returns `{ accessToken, refreshToken, expiresIn }`, with a 15-minute access token and a 30-day refresh token.
  - Register returns the user without tokens.
  - Wrong credentials return `401`. The OpenAPI document does not list that code.
- **Booking API:**
  - `POST /bookings` takes `{ venueId, serviceId, resourceId, startsAt }` and an `Idempotency-Key`.
  - Bookings carry `venueId` but not the venue name.
  - `GET /payments?bookingId=` returns the client secret while the payment is pending. It answers `404` until Payments has consumed `booking.held`.
- **Catalog API:**
  - Availability takes `serviceId`, `from`, `to` and an optional `resourceId`, and returns `timeZone`, `currency` and slots `{ resourceId, start, end, price }`.
  - The window is at most 14 days (`MAX_AVAILABILITY_DAYS`).
- **Solune UI** exports nine components and `solune-ui/styles.css` with `--sol-*` tokens.

## Goals / Non-Goals

**Goals:**

- The browser talks only to the Next.js server. Tokens and the gateway origin never leave it.
- Every page works without client-side data fetching where the URL can carry the state.

**Non-Goals:**

- No TanStack Query and no React Hook Form. Server components and server actions cover the data: two small forms and URL-driven pages. ADR 0011 records this departure from the architecture document.
- No Storybook in `apps/web`. Pages are composed from Solune components, which have their stories, interaction tests and a11y checks. App screens get the same coverage from the end-to-end tests: Playwright interactions plus axe per page.
- No SSE. The booking page refreshes on a timer while the booking is held.

## Decisions

### D1. Next.js server as the only gateway client

Server components and server actions call the gateway through one helper, `src/server/gateway.ts`. It:

- builds `createApiClient({ baseUrl: GATEWAY_URL, getAccessToken, fetch })`;
- reads the access token from cookies;
- adds `X-Forwarded-For` from the incoming request (`x-forwarded-for` last hop, else `x-real-ip`; production runs behind a proxy that sets the header);
- has a 10-second timeout.

Locally the gateway runs with `GATEWAY_TRUST_PROXY=1`.

**Alternative:** the browser calls the gateway directly. That would put tokens in JavaScript and require CORS on the gateway.

### D2. Session in httpOnly cookies, refreshed in `proxy.ts`

Next 16 renamed middleware to `proxy.ts`. The cookies:

- `rs_at`: the access token, with `maxAge = expiresIn`;
- `rs_rt`: the refresh token, 30 days.

Both are `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` when `NODE_ENV=production`.

On every page request, if `rs_at` is missing and `rs_rt` exists, `proxy.ts` calls `POST /auth/refresh`, then:

- on success, sets both cookies on the response and on the forwarded request, so the page sees them;
- on failure, deletes both.

`/bookings/*` without a session redirects to `/login?next=<path+query>`. Server actions check the session themselves and return a "sign in" result instead of throwing.

`next` is accepted only if it starts with a single `/` (not `//`). Anything else becomes `/`.

### D3. URL-driven pages

| Route                | Search params              | Data                                                                               |
| -------------------- | -------------------------- | ---------------------------------------------------------------------------------- |
| `/`                  | `category`, `cursor`       | `GET /venues`; categories come from the first unfiltered page                      |
| `/venues/[venueId]`  | `service`, `court`, `date` | `GET /venues/{id}`; availability for `date` 00:00–24:00 in the venue's time zone   |
| `/bookings`          | `cursor`                   | `GET /bookings`; venues fetched once per distinct `venueId` for name and time zone |
| `/bookings/[id]`     | —                          | `GET /bookings/{id}` and its venue                                                 |
| `/bookings/[id]/pay` | —                          | the booking, its venue, `GET /payments?bookingId=`                                 |

On `/`, "Load more" is a link that carries the cursor. The list shows the pages so far: the page keeps the previous cursors in a `cursors` param, comma-separated. This keeps it server-rendered.

On the venue page:

- the service, court and date controls are client components that `router.replace` the query;
- the slot grid is server-rendered from the query.

Defaults are the first service, the first court of that service, and today in the venue's time zone.

Dates use `@internationalized/date` (`today(timeZone)`, `toZoned`). The `Calendar` gets `minValue = today` and `maxValue = today + 13 days`.

### D4. Hold as a server action

`holdSlot(formData)`:

1. validates the body with `bookingCreateDto`;
2. calls `POST /bookings` with the `Idempotency-Key` from a hidden input;
3. on `201`, calls `redirect('/bookings/<id>/pay')`.

The key is generated when the slot picker renders for a given (service, court, date, slot), with `crypto.randomUUID()` on the server. It is stable across double submits and changes when the choice changes.

Results by gateway answer:

- `409`: `{ error: 'slot-taken' }`. The page shows the message and calls `router.refresh()`.
- No session: `{ error: 'sign-in', next }`. The client then navigates to `/login?next=…`.

Cancel is a server action too: it calls `POST /bookings/{id}/cancel` and then `revalidatePath`.

### D5. Payment with Stripe Elements

`src/config.ts` validates the environment with Zod at startup. `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` must match `^pk_test_`.

The page loads `loadStripe` once and renders `<Elements options={{ clientSecret }}>` with the `PaymentElement`. Submitting calls `stripe.confirmPayment({ confirmParams: { return_url: <origin>/bookings/<id> } })`.

If the payment lookup answers `404`, the page polls with `router.refresh()` every 2 s, until the payment appears or `holdExpiresAt` passes. The time left is a client countdown from `holdExpiresAt`.

### D6. Booking page polling

While the status is `held`, a small client component calls `router.refresh()` every 3 s. It stops when the status changes or `holdExpiresAt + 30 s` has passed. The 30 seconds give the expiry worker time to act.

### D7. Styling and i18n

- **Styling:** `app/globals.css` imports `tailwindcss` and `solune-ui/styles.css`, and maps the tokens with `@theme inline` (`--color-surface: var(--sol-color-surface)`, …). Pages use Tailwind for layout and Solune for controls.
- **i18n:** `next-intl` without i18n routing. `i18n/request.ts` returns `locale: 'en'` and `messages/en.json`.
- **Formatting:** dates and money use `useFormatter` and `getFormatter` with the venue's `timeZone` and `currency`. Prices are minor units divided by 100. Every currency the catalog uses has 2 decimals; a comment marks that as a shortcut.

### D8. Errors

`src/server/problem.ts` maps gateway results to a small union: `ok`, `not-found`, `conflict`, `invalid` (field errors), `unauthorized`, `unavailable` (`429`, `5xx`, timeout, network).

Pages handle the results this way:

- `not-found` calls `notFound()`;
- `unavailable` throws to the route's `error.tsx`, which shows a plain message and a "Try again" button (`reset()`).

Raw problem bodies are logged on the server only, without tokens.

### D9. Tests

- **Unit (Jest, existing preset):** `src/server/*` and pure helpers:
  - the cookie options;
  - the `next` sanitizer;
  - the problem mapping;
  - the forwarded-IP extraction;
  - the date window for a time zone;
  - money formatting;
  - the config validation (rejects `pk_live_`).
- **End to end (`test:integration`, Playwright, Chromium):**
  - The script runs `next build`. Playwright then starts a stub gateway (`e2e/stub-gateway.ts`, a Node `http` server with in-memory fixtures and a request log) and `next start` with `GATEWAY_URL` pointing at the stub.
  - Each spec scenario that does not need Stripe gets a test.
  - Every page also gets an `@axe-core/playwright` check.
  - The payment page is tested with a `pk_test_` key and Stripe.js blocked by `page.route`. The test asserts that the summary, the time left and the payment container are present.
  - `test:integration` is the task CI already runs. CI already installs Chromium (`solune-ui-booking`).
- **Manual:** one full run against the real stack with the developer's Stripe test keys: hold, pay with `4242 4242 4242 4242`, "Confirmed".

**Alternative:** run the real stack in end-to-end tests. That would need Testcontainers for five services plus Stripe keys in CI, which CI must not need.

## Risks / Trade-offs

- **[Stub drifts from the real gateway]** The stub's responses are typed with `@reservo/api-client` schema types, so a contract change breaks the build. The manual full-stack run covers the rest.
- **[`GATEWAY_TRUST_PROXY=1` lets anyone who reaches the gateway directly pick their IP]** The gateway is meant to sit behind the web server or a proxy. `.env.example` documents this; the deployment decides later.
- **[N venue lookups on My bookings]** Each lookup is cached by Catalog (30 s) and deduplicated per request. Pages hold at most 20 bookings.
- **[The `cursors` trail grows with each "Load more"]** Fine for a demo catalog. Revisit if the list grows past a few pages.
- **[Next 16 or next-intl peer ranges vs TypeScript 6]** Same handling as before: a `peerDependencyRules` entry with a comment.

## Migration Plan

None: the app is new. To run it locally:

1. start the stack as the README describes, with `GATEWAY_TRUST_PROXY=1`;
2. run `pnpm --filter @reservo/web dev` on `WEB_PORT` (3100).

## As built

Where the build differs from the plan above:

- **Formatting (D7):** dates and money use small pure helpers (`src/lib/format.ts`, `Intl` with the venue's zone and currency) instead of next-intl's formatter, so they are unit-tested without a React tree.
- **Availability window (D3):** the catalog takes local dates, so the picker asks for `from = to = date`; the window is `today` through `today + 13 days` in the venue's zone.
- **Picker state (D3):** the chosen slot is also in the URL (`slot`), so the sign-in hand-off returns to the same choice. "Load more" uses only the `cursors` trail, not a separate `cursor`.
- **Hold without a session (D4):** the server action redirects to `/login?next=...` itself instead of returning `{ error: 'sign-in' }` for the client to follow. The outcome is the same and it works without JavaScript.
- **Stripe key and start-up check (D5):** `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` is read at run time on the server and passed to the payment page as a prop, so it is not baked into the build. `instrumentation.ts` logs the configuration error and exits with code 1, because throwing there left a server that answered 500 to everything.
- **Refresh (D2):** `proxy.ts` skips the refresh on link prefetches, so two racing refreshes with a rotating token cannot revoke the session.
- **Loading skeletons (3.1):** `loading.tsx` sits on the search route group only. On a route with a Suspense fallback the status is sent before `notFound()` runs, which would turn the venue 404 into a 200.
- **Versions:** Next 16.5.2 and next-intl 4.17.3. The newest releases were under a day old, which the repository's `minimumReleaseAge` refuses; no exclusion was added. No install script was enabled.
- **Tests (D9):** the stub gateway runs on Node's type stripping (`node e2e/stub/server.ts`, no extra tool). Axe skips React Aria's `[data-live-announcer]` node: after a pending button it briefly holds an unlabeled `role="img"` element (a Solune `Button` issue, not page content). Two extra checks cover the start-up configuration errors.
- **Not changed:** `solune-ui`, the services and the gateway.
