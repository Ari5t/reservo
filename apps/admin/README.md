# Reservo admin

The Next.js app for platform staff: they review venues, block abusive accounts and manage other staff. It admits `superadmin`, `admin` and `moderator`; anyone else gets a page that links to the public site. It is separate from [`apps/web`](../web/README.md) ([ADR 0015](../../docs/adr/0015-separate-business-and-admin-apps.md)): its own port, sign-in and cookies (`ra_at`, `ra_rt`), with the session code shared through [`@reservo/web-session`](../../packages/web-session). All text is in `messages/en.json`.

## Run

Start the stack and the services as the [root README](../../README.md) describes (Auth, Catalog and the gateway are enough for this app), with the gateway behind the web server:

```bash
GATEWAY_TRUST_PROXY=1 pnpm --filter @reservo/gateway dev
pnpm --filter @reservo/admin dev          # http://localhost:3102
```

See [apps/web/README.md](../web/README.md#run) for what `GATEWAY_TRUST_PROXY=1` means.

The first account is `superadmin@reservo.local`, with `SEED_SUPERADMIN_PASSWORD` from `.env`. It creates admins and moderators on `/staff`. Each gets a temporary password that must be changed at first sign-in.

## Pages by role

| Page                | superadmin, admin                                 | moderator          |
| ------------------- | ------------------------------------------------- | ------------------ |
| `/venues`           | Pending venues, oldest first; filter by status    | The same           |
| `/venues/[venueId]` | Approve, reject, suspend, restore; link to owner  | Approve and reject |
| `/users`            | Find client and owner accounts, block and unblock | `403`              |
| `/staff`            | List staff, create an account, deactivate         | `403`              |

A superadmin creates and deactivates admins and moderators; an admin only moderators. The services enforce every permission ([ADR 0017](../../docs/adr/0017-staff-roles.md)); `src/lib/permissions.ts` only chooses which controls to show.

No page can be framed (`Content-Security-Policy: frame-ancestors 'none'`) or indexed.

## Environment

The app reads the root `.env` (see `.env.example`), validates these when it starts and exits with a message if one is wrong.

| Variable      | Meaning                                                                      |
| ------------- | ---------------------------------------------------------------------------- |
| `GATEWAY_URL` | Gateway origin, used by the Next.js server only                              |
| `WEB_URL`     | The public site, linked from the wrong-app page                              |
| `ADMIN_PORT`  | Port of `dev` and `start` (default 3102); the scripts read it from the shell |

## Commands

```bash
pnpm --filter @reservo/admin test               # unit tests (Jest)
pnpm --filter @reservo/admin test:integration   # builds, then Playwright against a stub gateway
pnpm --filter @reservo/admin build
```

The end-to-end tests need Chromium once per machine; the same install serves `solune-ui`:

```bash
pnpm --filter solune-ui exec playwright install chromium
```

Playwright starts a stub gateway (`e2e/stub/server.ts`, in memory, typed by the API client's OpenAPI types, enforcing the roles of ADR 0017) on port 3290 and `next start` on port 3291.
