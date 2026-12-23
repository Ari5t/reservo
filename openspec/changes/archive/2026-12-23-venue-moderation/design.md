# Design

## Context

See `proposal.md` for the motivation and [ADR 0017](../../../docs/adr/0017-staff-roles.md) for the statuses and permissions. What shapes the approach:

- `VenueChanges.apply` is the one path for owner changes: it locks the venue row, applies the change, bumps the revision, records `venue.updated`, then invalidates the availability cache.
- `loadVenue(…, { public: true })` is the only source for the public read and for availability. The public list has its own `archived_at IS NULL` filter.
- Booking validates a hold by asking Catalog for availability and turns a `404` into `422`. It needs no change.
- `consumeEvents` with `DrizzleInboxStore` gives exactly-once handling. Catalog already uses it for booking events.
- `BearerAuthGuard` with `@Roles` already accepts the staff roles.

## Goals / Non-Goals

**Goals:**

- One check decides whether a venue is public, so no read can forget the status.
- Concurrent decisions, and a decision that races with a block, end in one well-defined status.

**Non-Goals:**

- A copy of blocked owners in Catalog (D5).
- An audit log of who decided what.

## Decisions

### D1. Two columns, and `archived_at` stays separate

`venues` gains `status text NOT NULL` (typed with the `venueStatuses` constant from contracts, like `busy_intervals.status`) and `status_reason text`. Archiving is the owner's choice and moderation is the platform's, so they stay independent.

The migration makes existing rows active and new rows pending. The generated SQL is edited by hand:

```sql
ALTER TABLE venues ADD COLUMN status text DEFAULT 'active' NOT NULL;
ALTER TABLE venues ALTER COLUMN status SET DEFAULT 'pending';
ALTER TABLE venues ADD COLUMN status_reason text;
```

A test migrates a database that holds a venue at `0000`. The seed inserts `status: 'active'` explicitly.

**Alternative:** fold archiving into the status. Rejected: restoring a suspended venue would have to remember whether it was archived.

### D2. Transitions in one table

A pure module holds the rules:

| Action     | From        | To          | Reason   | Roles                        |
| ---------- | ----------- | ----------- | -------- | ---------------------------- |
| `approve`  | `pending`   | `active`    | cleared  | superadmin, admin, moderator |
| `reject`   | `pending`   | `rejected`  | required | superadmin, admin, moderator |
| `suspend`  | `active`    | `suspended` | required | superadmin, admin            |
| `restore`  | `suspended` | `active`    | cleared  | superadmin, admin            |
| `resubmit` | `rejected`  | `pending`   | cleared  | the owner                    |

Any other starting status is `409`, including a repeated approve. That is one rule, and it tells the slower of two moderators that somebody else has decided.

### D3. The same change path for staff

`VenueChanges` keeps its transaction, revision, event and cache steps in one private method that takes the row condition. `apply` passes "this venue, this owner"; a new `moderate` passes "this venue, not archived". The row lock orders concurrent decisions, and the status is checked after the lock.

### D4. Status changes publish `venue.updated`

The payload stays `{ venueId, revision }`. A consumer that reads the venue through the public API gets `404` for one that is no longer active, which is what the phase 3 reindexer needs.

**Alternative:** a `venue.status-changed` event with status and reason. Rejected: nothing would consume it. It can be added when owners get emails about decisions.

### D5. Blocked owner

A new `UserEventsService` consumes `user.blocked` on its own queue, `catalog.user-events`, so a failing user event never delays booking events. The handler runs in the inbox transaction and uses one statement:

```sql
UPDATE venues
SET status = CASE status WHEN 'active' THEN 'suspended' ELSE 'rejected' END,
    status_reason = 'owner_blocked', revision = revision + 1, updated_at = now()
WHERE owner_id = $1 AND status IN ('active', 'pending')
RETURNING id, revision
```

It then records one `venue.updated` per row. If an approval commits first, Postgres evaluates the updated row again and suspends it; if the block commits first, the approval gets `409`. After the commit, the cache of every venue of that owner is invalidated.

Pending venues are rejected, which ADR 0017 did not say. Leaving them pending would let a moderator, who cannot see blocked users, publish one. Suspending them would let a later restore skip the review. After an unblock, the owner resubmits. The ADR gets a line about this.

`user.unblocked` is not bound to the queue.

**Alternative:** store blocked owners in Catalog and refuse to approve or restore their venues. It also covers the gap in the first risk below, but needs a second projection of Auth's state. Not worth it for a gap of one token lifetime.

### D6. Reason is text

`statusReason` is a string of up to 500 characters shown to the owner. The one value written by the system is the constant `owner_blocked`, exported from contracts, which the apps will translate.

### D7. API shapes

| Endpoint                         | Body or query               | Success                       |
| -------------------------------- | --------------------------- | ----------------------------- |
| `GET /admin/venues`              | `status`, `limit`, `cursor` | `200` `{ items, nextCursor }` |
| `GET /admin/venues/:id`          | none                        | `200` staff venue             |
| `POST /admin/venues/:id/approve` | none                        | `200` staff venue             |
| `POST /admin/venues/:id/reject`  | `{ reason }`                | `200` staff venue             |
| `POST /admin/venues/:id/suspend` | `{ reason }`                | `200` staff venue             |
| `POST /admin/venues/:id/restore` | none                        | `200` staff venue             |
| `POST /venues/:id/resubmit`      | none                        | `200` venue                   |

- `venueJson` gains `status` and `statusReason`. Owner and public reads share this schema, as they do with `archivedAt`; a public venue is always `active` with a `null` reason.
- The staff venue is `venueJson` plus `ownerId`. A staff list item is the venue summary plus `ownerId`, `status`, `statusReason` and `createdAt`.
- The list reuses the cursor and order of the public list. Oldest first is also the fair order for a queue.
- None of the routes takes `Idempotency-Key`: a repeat is a harmless `409`.

The gateway's `admin` route helper is tied to Auth, so it takes the upstream and roles as parameters or gets a sibling for Catalog.

## Risks / Trade-offs

- **[A blocked owner can create or resubmit a venue until the access token expires]** The venue is only `pending`, for at most 15 minutes after the block, and staff can reject it. The same lifetime applies to a deactivated moderator (ADR 0017).
- **[An owner can change an active venue without a new review]** Staff can suspend it. A review of every edit would block routine price and hours changes.
- **[A venue enters the queue before its owner has added courts]** An approved empty venue offers no slots, so it does no harm. A `draft` status can come with `business-app` if it is needed.
- **[Clients with a booking at a suspended venue lose its name]** "My bookings" and emails already handle a `404` for archived venues: no venue name, and times in UTC in emails. `owner-cancel` will send emails for suspended venues, so it must solve this first.
- **[Owners blocked before this change keep their venues]** The queue does not exist yet when their event is published. Staff suspend these venues by hand.

## Migration Plan

1. Run Catalog's `db:migrate`. The old Catalog keeps working: it ignores the columns, but venues it creates are `pending`.
2. Deploy Catalog, then the gateway.

Rollback: deploy the old Catalog. It ignores the status, so pending, rejected and suspended venues become public; archive them first if that matters.
