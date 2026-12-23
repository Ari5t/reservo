# Proposal

## Why

Staff accounts, user blocking and venue moderation exist only as gateway routes, so today a moderator needs `curl` to approve a venue. Until staff have screens, an owner who signs up can never get a venue published by a person. This change adds the staff app that [ADR 0015](../../../../docs/adr/0015-separate-business-and-admin-apps.md) decided on.

## What Changes

- New Next.js app `apps/admin` (`@reservo/admin`) on its own port, with its own sign-in and its own cookies (`ra_at`, `ra_rt`). It admits only `superadmin`, `admin` and `moderator`; anyone else sees a wrong-app page with a link to the public site.
- First sign-in with a temporary password asks for a new one on the same page and then signs the person in.
- **Venues:** a moderation queue (pending venues, oldest first), a list filtered by status, and a review page with everything the owner entered. Staff approve, reject, suspend and restore from it, as their role allows.
- **Users** (superadmin and admin): find client and owner accounts by email or role, block and unblock them.
- **Staff** (superadmin and admin): list staff, create an account with a temporary password, deactivate one.
- `GET /admin/users` gets an `id` filter. A venue names its owner only by id, so without the filter an admin who reviews an abusive venue cannot find the account to block.
- `packages/web-session` gains the code that starts and ends a session, taken from `apps/web`, and reports why the gateway refused with `403`. `apps/web` behaves as before.
- Out of scope: statistics (`platform-stats`), cancelling a venue's bookings (`owner-cancel`), reactivating staff, changing a password at will, two-factor sign-in, an audit log.

## Capabilities

### New Capabilities

- `admin-console`: the staff app: who gets in, first sign-in, venue moderation, users and staff screens.

### Modified Capabilities

- `user-blocking`: the user list accepts an `id` filter.
- `workspace`: the layout lists `apps/admin`.

`web-session` does not change: it describes the public web app, and every requirement in it holds before and after.

## Impact

- Phase 2. Services touched: Auth (one query filter) and the gateway (its OpenAPI document). No migration, no event.
- Code: new `apps/admin`; `packages/web-session`; `apps/web/src/server/auth-actions.ts`; `adminUserListQuery` in `packages/contracts`; the regenerated `packages/api-client/openapi.json`.
- Configuration: `ADMIN_PORT` (default 3102) and `WEB_URL` in `.env.example`.
- Dependencies: no new third-party package. A `supports-color` override may be needed in `pnpm-workspace.yaml` (design D8).
- Docs: `apps/admin/README.md`, root `README.md`, ADR 0015.
