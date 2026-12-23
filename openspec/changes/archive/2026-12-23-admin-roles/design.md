# Design

## Context

See `proposal.md` for the motivation and [ADR 0017](../../../docs/adr/0017-staff-roles.md) for the decided permissions. What shapes the approach:

- `userRoles` in contracts feeds the Postgres enum, the JWT claims, the gateway's `ALL_ROLES` and the `user.registered` v1 payload.
- Drizzle runs all pending migrations in one transaction.
- `UsersService.create` always records `user.registered`; Notifications stores the address from it.
- Auth has its own `BearerAuthGuard` without roles. Booking already returns typed problems through `ProblemException`.
- The gateway checks the role in the token and never calls Auth to verify a request.

## Goals / Non-Goals

**Goals:**

- A refused account (blocked, deactivated, temporary password) never receives a token, so no other service needs to know these states.
- The rules that matter most (one superadmin, one event per block) hold under concurrent requests.

**Non-Goals:**

- Immediate revocation of access tokens. ADR 0017 accepts one token lifetime (15 minutes at most).
- An audit log of who blocked whom.

## Decisions

### D1. Roles in contracts

`userRoles` gains `superadmin`, `admin` and `moderator`. A new `staffRoles` constant lists these three.

`user.registered` v1 keeps its own enum of `client`, `owner` and `operator`, so the published contract does not change. Staff accounts record no event: no consumer needs a staff address, and it keeps staff emails inside Auth.

**Alternative:** widen the v1 enum and publish staff too. Rejected: it spreads staff emails to Notifications for no use.

### D2. Migration recreates the enum type

Postgres does not allow a value added with `ALTER TYPE … ADD VALUE` to be used in the same transaction, and the superadmin index uses one. Drizzle runs everything in one transaction, so the generated SQL would pass on an empty database and fail on an existing one. The migration is edited by hand:

```sql
ALTER TYPE user_role RENAME TO user_role_old;
CREATE TYPE user_role AS ENUM ('client','owner','operator','superadmin','admin','moderator');
ALTER TABLE users ALTER COLUMN role TYPE user_role USING role::text::user_role;
DROP TYPE user_role_old;
ALTER TABLE users ADD COLUMN blocked_at timestamptz;
ALTER TABLE users ADD COLUMN must_change_password boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX users_one_superadmin_idx ON users (role) WHERE role = 'superadmin';
```

A test migrates a database that already holds users at migration `0000`.

### D3. One `blocked_at` column for blocking and deactivation

Both mean "no new session", so login and refresh check one column. The API names it `blockedAt` for users and `deactivatedAt` for staff. Only blocking a non-staff account publishes an event.

### D4. Login states and the password change

After the password is verified, login checks in this order:

1. `blocked_at` set: `403` `account-blocked`.
2. `must_change_password`: `403` `password-change-required`.
3. Otherwise a token pair.

A wrong password always gives the existing `401`, so the states are visible only to someone who knows the password.

`POST /auth/change-password` takes `{ email, currentPassword, newPassword }` and is public. In one transaction it locks the user row, checks `blocked_at` again, stores the new hash, clears the flag, revokes all refresh tokens and inserts the first token of a new family.

**Alternative:** issue a restricted token at first sign-in. Rejected: every service would have to recognise and refuse it.

### D5. Blocking and races

Block, unblock and deactivate lock the user row with `SELECT … FOR UPDATE`, and do nothing if the state is already the requested one. The state change, the token revocation and the event share one transaction.

Login and refresh insert a refresh token, so they first take a `FOR SHARE` lock on the user row and check it again: login compares the password hash and `blocked_at`, refresh checks `blocked_at` and then the token. They wait for a running block or password change, and its revocation cannot miss a token they insert. Everything locks the user row before token rows, so these requests do not deadlock. `unblock` also revokes tokens again, as a second line of defence.

### D6. Staff endpoints in Auth

A new `AdminController` under `/admin` uses `BearerAuthGuard` and then a `StaffGuard`. The guard loads the caller by `sub` and requires no `blocked_at` and a stored role of `superadmin` or `admin`. This costs one query and closes the gap where a deactivated admin could create a new account until the access token expires.

Who may act on which role is one pure function, `canManage(actorRole, targetRole)`, used by create and deactivate.

| Endpoint                           | Body or query                      | Success             |
| ---------------------------------- | ---------------------------------- | ------------------- |
| `POST /admin/staff`                | `{ email, password, role }`        | `201` staff account |
| `GET /admin/staff`                 | none                               | `200` `{ items }`   |
| `POST /admin/staff/:id/deactivate` | none                               | `200` staff account |
| `GET /admin/users`                 | `role`, `email`, `limit`, `cursor` | `200` page of users |
| `POST /admin/users/:id/block`      | none                               | `200` user          |
| `POST /admin/users/:id/unblock`    | none                               | `200` user          |

The staff list has no pages: it is a handful of people. The user list uses a keyset cursor over `(created_at, id)`, the same format as Booking's client list. The email filter escapes `%`, `_` and `\` before `ILIKE`. Ids are validated as UUIDs; a malformed one is `404`.

Booking's `ProblemException` and cursor helpers are service code, and services do not import each other. The implementer first checks for a shared package that fits; otherwise Auth gets its own small versions.

### D7. Gateway and clients

The table gets the six routes above with access `['superadmin', 'admin']`, and the public `/auth/change-password`. Only `POST /admin/staff` accepts `Idempotency-Key`; its response has no credentials. `openapi.json` and the API client are regenerated with the existing scripts.

### D8. Registration and seed

`registerDto` gets `accountType: z.enum(['client', 'owner']).default('client')`. The default keeps `apps/web`, the k6 script and existing tests unchanged.

The seed adds `superadmin@reservo.local` with `SEED_SUPERADMIN_PASSWORD`. It goes through the same create path, which skips on any unique conflict, so a second run is safe.

### D9. Web message

`loginAction` maps the existing `forbidden` outcome to a new `not-allowed` error with one message for both `403` types. Clients and owners can only meet `account-blocked`; staff belong in `apps/admin`, which will handle `password-change-required`.

## Risks / Trade-offs

- **[A blocked user keeps access for up to 15 minutes]** Accepted in ADR 0017. Auth's own staff endpoints are stricter (D6).
- **[The creator knows the temporary password]** It opens no session until it is changed, and changing it revokes everything earlier.
- **[A forgotten staff password has no reset]** The superadmin deactivates the account and creates one with another email. A reset can come with `admin-app` if it is needed.
- **[The email filter puts part of an address in the URL, and request URLs are logged]** Acceptable for local use. Review log retention before a public deployment.
- **[`ILIKE '%…%'` scans the table]** Fine at this size; add a trigram index if the user table grows.

## Migration Plan

1. Add `SEED_SUPERADMIN_PASSWORD` to `.env`, run Auth's `db:migrate`, then `db:seed`.
2. Deploy the services together: an older service answers `401` to a token with a new role.

Rollback: staff rows must be deleted before the old enum can be restored.
