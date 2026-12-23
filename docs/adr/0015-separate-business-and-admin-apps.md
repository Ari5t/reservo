# ADR 0015: Separate business and admin apps

- Status: accepted
- Date: 2026-12-18
- Supersedes: the "Dashboard" decision in `docs/architecture.md` (a route group inside `apps/web`)

## Context

Phase 1 put the owner dashboard in a `(dashboard)` route group of `apps/web`: one auth, one build, one deploy. Phase 2 adds platform staff (superadmin, admin, moderator) who moderate venues and block users, and grows the owner side into full venue management with its own statistics. Three audiences now share one app: clients, owners and staff. A staff session in the public site, or a staff screen shipped in the public bundle, is a risk that buys nothing.

## Decision

1. **Three Next.js apps:** `apps/web` (clients and the embed routes), `apps/business` (owners), `apps/admin` (superadmin, admin, moderator). Each runs on its own origin.
2. **Each app has its own sign-in and its own cookies** (prefixes `rs_`, `rb_`, `ra_`), following ADR 0011: the Next.js server is the only gateway client and tokens live in `HttpOnly` cookies. No single sign-on between the apps; an owner who also books as a client signs in twice.
3. **Each app admits only its roles.** `business` admits `owner`; `admin` admits `superadmin`, `admin` and `moderator`. Another role gets a wrong-app page with a link to the right app, the same pattern as the wrong-role pages in `apps/web`.
4. **Shared session code moves to `packages/web-session`**: the gateway client, the refresh proxy (one refresh per page request, no refresh on prefetch), cookie helpers and `safeNext`. The refresh race is solved once.
5. `/dashboard` moves from `apps/web` to `apps/business`; `apps/web` keeps a "For business" link.

## Consequences

- Staff code and sessions never reach the public site; each app can be released on its own.
- Three builds and three deployments instead of one. Turborepo keeps CI to what changed.
- Signing in twice is acceptable for a demo; SSO can come later if it is ever needed.
- **Alternatives rejected:**
  - Keep route groups in `apps/web`: one deploy, but staff screens ship with the public site and role checks are the only wall.
  - One app per role group but shared cookies on a parent domain: brings back the cross-app session leak the split is meant to remove.

## Update: the admin app exists (change `admin-app`)

`apps/admin` runs on port 3102 with the `ra` cookie prefix. From `@reservo/web-session` it takes the gateway client, the refresh proxy, `startSession` and `endSession`, `unwrap` and `safeNext`. It copies about 150 lines of boilerplate from `apps/web` (global styles, the Solune client boundary, the locale provider, instrumentation, the `next-intl` setup, `formatMoney`), which hold no security logic; `apps/business` will be the third copy and should decide whether they become a package. Its proxy does not redirect a server action, because the browser cannot follow that; the action redirects to sign-in itself. `apps/business` does not exist yet, so `/dashboard` is still in `apps/web`.

## Update: the business app exists (change `business-app`)

`apps/business` runs on port 3101 with the `rb` cookie prefix. `/dashboard` left `apps/web`, which links to the business app from every page.

**Boilerplate stays copied.** Five files are identical in the three apps (`globals.css`, the locale provider, `instrumentation.ts`, the `next-intl` request setup, `error.tsx`), about 110 lines without logic. A package for them would need its own build, a client boundary, `next-intl` and Tailwind source paths, which is more to maintain than the copies.

**Shared proxy rule.** The session proxy never redirects a server action (a `POST` with a `next-action` header), in any app: the browser cannot read a redirect as an action's answer. The token refresh still runs first; the action then gets `401` from the gateway and redirects to sign-in itself. So every server action must send a lost session to sign-in.
