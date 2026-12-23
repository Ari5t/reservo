# Proposal

## Why

Phase 2 lets businesses sign up themselves and needs platform staff to moderate them. Today Auth only creates clients, owners exist only in the seed, and there is no staff role and no way to stop an abusive account. Every later phase 2 change depends on these roles.

## What Changes

Phase 2, first change ([ADR 0017](../../../docs/adr/0017-staff-roles.md)). Services touched: Auth, gateway, `packages/contracts`, `packages/api-client`, and one sign-in message in `apps/web`.

- Three new roles in the JWT: `superadmin`, `admin`, `moderator`.
- Exactly one `superadmin`, created by the seed only.
- A superadmin creates admins and moderators, an admin creates moderators. The creator sets a temporary password.
- A person with a temporary password gets no tokens until they change it, through a new `POST /auth/change-password`.
- Staff can be listed and deactivated.
- `POST /auth/register` accepts an optional `accountType` (`client` or `owner`), `client` by default, so existing callers keep working.
- Superadmin and admin list users and block or unblock them. Auth publishes `user.blocked` and `user.unblocked`.
- The web sign-in page tells a blocked person that the account cannot sign in, instead of "Email or password is incorrect".

Out of scope: any admin or business screen (`admin-app`, `business-app`), Catalog's reaction to `user.blocked` (`venue-moderation`), an `accountType` choice in `apps/web`, reactivating deactivated staff, resetting a forgotten password, two-factor sign-in.

## Capabilities

### New Capabilities

- `staff-accounts`: the single superadmin, creating, listing and deactivating staff, and temporary passwords.
- `user-blocking`: listing client and owner accounts, blocking and unblocking them, and what a block does to sessions.

### Modified Capabilities

- `user-auth`: `accountType` at registration, a password change endpoint, the superadmin in the seed.
- `event-contracts`: `user.blocked` v1 and `user.unblocked` v1.
- `api-gateway`: staff routes with their roles; `/auth/change-password` joins the routes whose responses are never stored.
- `web-session`: the message for an account that may not sign in.

## Impact

- **Database:** one Auth migration: new role values, `blocked_at` and `must_change_password` on `users`, a unique index for the superadmin.
- **API:** seven new gateway routes; `openapi.json` and the API client are regenerated. No breaking change.
- **Environment:** the Auth seed needs a new `SEED_SUPERADMIN_PASSWORD`. Local `.env` files must add it before the next seed.
- **Dependencies:** none added.
