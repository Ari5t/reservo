# Design

## Context

See `proposal.md` for the motivation, [ADR 0015](../../../../docs/adr/0015-separate-business-and-admin-apps.md) for the split into apps and [ADR 0017](../../../../docs/adr/0017-staff-roles.md) for the permission table. What shapes the approach:

- The gateway already has every route the screens need. Services enforce every permission; the app only decides what to show.
- `@reservo/web-session` gives a new app its gateway client, refresh proxy and cookie names. Setting the cookies after a login and clearing them at sign-out still live in `apps/web/src/server/auth-actions.ts`.
- Its `Outcome` maps every `403` to `{ kind: 'forbidden' }` and drops the problem type. The login has two different `403`s: `account-blocked` and `password-change-required`.
- Cookies are not separated by port. On `localhost` the web and admin apps share a cookie jar, and only the prefix keeps the sessions apart.
- `apps/web` has settled patterns: pages rendered on the server from the URL, forms as server actions with `useActionState`, `Dialog` confirmations, Playwright against a typed stub gateway.

## Goals / Non-Goals

**Goals:**

- The third app (`business-app`) can start from `@reservo/web-session` without copying session code again.
- The rules about who sees which control are in one tested module.

**Non-Goals:**

- New Solune components. `TextField`, `Select`, `Dialog`, `Badge` and `Button` cover the screens; the reason is a single-line field.
- A shared package for app boilerplate (D7).
- Closing the 15-minute window in which a deactivated moderator's access token still works in Catalog (accepted in ADR 0017).

## Decisions

### D1. Sessions start and end in `@reservo/web-session`

`createGateway` also returns:

- `startSession(tokens)`: sets both cookies;
- `endSession()`: revokes the refresh token at the gateway and deletes both cookies, whatever the gateway answers.

`apps/web` uses them in place of its own code, with no change in behavior. The forms, messages and landing rules stay in each app, because they differ.

**Alternative:** share the whole login action. Rejected: web holds a slot after signing in, admin changes a temporary password, and an action with options for both is harder to read than two short ones.

### D2. `forbidden` carries the problem type

`Outcome` becomes `{ kind: 'forbidden'; type?: string }`, filled from the problem body when `type` is a string. Existing callers compare only `kind` and do not change.

### D3. The password change is a second step of the same form

The login action answers `change-password` when the gateway says `password-change-required`. The client form keeps the email and the temporary password in React state, adds a "New password" field, and submits all three to a second action, which calls `POST /auth/change-password`. The response is a token pair, so `startSession` finishes the sign-in. The server never echoes a password back.

**Alternative:** a `/change-password` page. Rejected: the temporary password would have to travel there in a URL or a cookie, or be typed twice.

### D4. Wrong app and wrong role are one forbidden page

All pages except `/login` sit in a `(console)` route group. Its layout calls `forbidden()` when the role in the access token is not a staff role, as the owner dashboard does. For a moderator on `/users` or `/staff` the gateway's own `403` reaches the same page through `unwrap`. `forbidden.tsx` reads the role: a staff role gets "your role can't open this page"; any other gets the wrong-app text, the link to `WEB_URL` and "Sign out".

A client or owner who signs in does get `ra_` cookies, as ADR 0015 describes. They open nothing: the gateway refuses these roles on every `/admin` route.

`WEB_URL` is a new required variable, checked at start like `GATEWAY_URL`.

### D5. What a person may do, in one module

`src/lib/permissions.ts` has two pure functions: the venue decisions for a role and a status, and the staff roles a role may create or deactivate. Pages use them to choose controls. They repeat rules that Catalog (`transitions.ts`) and Auth (`permissions.ts`) enforce, and a unit test checks them against the table in ADR 0017. If they drift, a person sees a button that answers "not allowed"; no permission is gained.

**Alternative:** move the services' tables to `packages/contracts`. Rejected: contracts hold data shapes, and the services would share policy to save the app about ten lines.

### D6. Lists

- Filters live in the URL. The venue filter is a row of links; the user search is a plain `GET` form, so both work before the scripts load.
- An unknown `status` or `role` in the URL falls back to the default instead of reaching the gateway as a `400`.
- Paging is one `cursor` parameter with "Next page" and "Back to first page". The staff list has no pages. `apps/web` keeps every earlier page on screen with a `cursors` trail; a work queue does not need that, and a decision changes the pages anyway.
- Dates use UTC and say so, because staff do not share a time zone. Opening hours and exceptions are the venue's local times.
- `adminUserListQuery` gains `id: z.uuid()`, and `listUsers` one condition. The owner link on a venue is `/users?id=<ownerId>`.

Each decision is a server action that answers a small state (`not-allowed`, `already-decided`, `invalid`, `unavailable`) and revalidates the page, also after a conflict, so the current status appears.

### D7. Boilerplate is copied

`globals.css`, the Solune client boundary, the locale provider, `instrumentation.ts`, the `next-intl` setup and `formatMoney` are copied from `apps/web`, about 150 lines in all. They contain no security logic, and two copies do not yet show what a shared package should look like. `business-app` will be the third copy and should decide.

### D8. One copy of `next` in the lockfile

pnpm makes one copy of `next` for each set of resolved peers. When `@reservo/web-session` and an app get different copies, `cookies()` can fail outside its request scope. A plain install already produced two copies once, because `openapi-typescript` asks for `supports-color` 10 and the rest of the tree uses 8, and the lockfile entry was then edited by hand.

After adding the app, a plain `pnpm install` must leave one copy. If it does not, add this to `pnpm-workspace.yaml` in place of another manual edit:

```yaml
overrides:
  'openapi-typescript>supports-color': ^8.1.1
```

That is below the range the package declares, so the client must then be generated and its tests run with version 8, which this change does anyway for the `id` filter.

### D9. Hardening for a staff app

`next.config.ts` sends `Content-Security-Policy: frame-ancestors 'none'` on every path, because blocking an account is a few clicks and the embed widgets will soon make other Reservo pages frameable. The root layout sets `robots: noindex`. A full CSP is left for the deployment change.

### D10. Tests and ports

The app runs on `ADMIN_PORT`, 3102 by default (3101 stays free for `business`). Playwright uses its own stub gateway and ports (3290 and 3291), because Turborepo may run both apps' suites at once. The stub is typed by the generated client, enforces the roles of ADR 0017 and holds venues, users and staff in memory.

## Risks / Trade-offs

- [The stub drifts from the real gateway] → its answers use the OpenAPI types, and a manual run on the real stack is a task.
- [Moving cookie code breaks sign-in on the public site] → the web unit and end-to-end tests run unchanged.
- [The `supports-color` override breaks client generation later] → every build generates the client, so CI fails at once.
- [An admin types a weak temporary password] → at least 10 characters, and it stops working after the first sign-in.
- [Owners write venue names and attributes that staff read] → React escapes them, attribute values are printed as text, and none becomes a link.
