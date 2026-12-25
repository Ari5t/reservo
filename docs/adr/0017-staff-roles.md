# ADR 0017: Staff roles and venue moderation

- Status: accepted
- Date: 2026-12-18

## Context

Owners can only come from the seed, and a venue an owner creates is public at once. Phase 2 lets businesses sign up themselves, so venues need moderation, and the platform needs staff to do it.

## Decision

1. **Explicit roles in the JWT:** `superadmin`, `admin`, `moderator`, next to `client`, `owner` and the unused `operator`. A role, not a "created by seed" flag, so a guard checks one claim and a reseeded user keeps its rights.
2. **Exactly one `superadmin`, from the seed only.** No API creates, changes or deactivates it.
3. **Permissions:**

   | Action                           | superadmin | admin          | moderator |
   | -------------------------------- | ---------- | -------------- | --------- |
   | Create an admin                  | yes        | no             | no        |
   | Create a moderator               | yes        | yes            | no        |
   | Approve or reject a venue        | yes        | yes            | yes       |
   | Suspend or restore a venue       | yes        | yes            | no        |
   | Cancel bookings                  | yes        | yes            | no        |
   | Block or unblock a user          | yes        | yes            | no        |
   | Platform statistics              | yes        | yes            | yes       |
   | Deactivate an admin or moderator | yes        | moderator only | no        |

4. **Staff get a temporary password** from whoever creates them and must change it at first sign-in.
5. **Public sign-up takes `accountType: client | owner`**, never a raw role. An owner account is active at once; what is moderated is the venue.
6. **Venues are moderated, not accounts.** Status `pending → active`, `pending → rejected` (with a reason; the owner edits and resubmits), `active → suspended → active`. Only `active` venues appear in search and widgets. Existing venues migrate to `active`.
7. **Blocking a user:** Auth sets `blocked_at`, revokes the refresh tokens and publishes `user.blocked`. An access token lives until it expires; the gateway does not call Auth on every request. Catalog suspends the owner's active venues and rejects their pending ones, both with reason `owner_blocked`, so a moderator cannot publish a blocked owner's venue and a restore never skips the review. Confirmed bookings are not cancelled automatically: an admin decides, with a bulk "cancel future bookings" action that refunds in full. Unblocking does not restore venues; an admin restores each suspended one, and the owner resubmits a rejected one.

## Consequences

- A blocked user keeps access for at most one access-token lifetime.
- Moderation adds a status to every venue query in Catalog; search and availability filter on `active`.
- Two-factor sign-in for staff is deferred to Later.
- **Alternatives rejected:**
  - Owners become owners only after their first venue is approved: mixes account and venue moderation, and the owner has no app to use while waiting.
  - Admins invite owners by email: an invite flow with tokens for no gain over self-service sign-up.
