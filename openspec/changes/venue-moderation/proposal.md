# Proposal

## Why

Anyone can now register as an owner, and a venue an owner creates is public at once. Platform staff exist since `admin-roles`, but they cannot review a venue or take one down, and blocking an owner leaves their venues open for booking.

## What Changes

Phase 2, second change ([ADR 0017](../../../docs/adr/0017-staff-roles.md)). Services touched: Catalog, gateway, `packages/contracts`, `packages/api-client`, and test fixtures in `apps/web`.

- A venue has a status: `pending`, `active`, `rejected` or `suspended`, with a reason for the last two.
- **BREAKING** (behavior): a new venue starts as `pending` and is not public until staff approve it. Existing and seeded venues are `active`.
- Search, public venue reads and availability answer only for `active` venues, so only these can be booked.
- Moderators, admins and the superadmin list venues by status, read any venue, and approve or reject a pending one.
- Admins and the superadmin suspend an active venue and restore a suspended one.
- Owners see the status and the reason, and resubmit a rejected venue.
- When an owner is blocked, Catalog suspends their active venues and rejects their pending ones, with the reason `owner_blocked`. Unblocking restores nothing.
- Every status change publishes the existing `venue.updated`; there is no new event type.

Out of scope: any admin or business screen (`admin-app`, `business-app`), cancelling bookings of a suspended venue (`owner-cancel`), emails to owners about decisions, a history of decisions, a new review after an owner edits an active venue.

## Capabilities

### New Capabilities

- `venue-moderation`: the venue status and its transitions, who may make them, the staff list and read, resubmission, and what happens to venues of a blocked owner.

### Modified Capabilities

- `venue-catalog`: public reads require an active status; `venue.updated` also covers staff decisions and owner blocks.
- `slot-availability`: a venue that is not active is unknown; a status change makes cached answers stale.
- `api-gateway`: the staff venue routes with their roles.

## Impact

- **Database:** one Catalog migration: `status` and `status_reason` on `venues`; existing rows become `active`.
- **API:** seven new gateway routes. Venue responses gain `status` and `statusReason`. `openapi.json` and the API client are regenerated.
- **Messaging:** Catalog consumes `user.blocked` on a new queue, `catalog.user-events`.
- **Tests and scripts:** a venue created through the API must be approved before it can be booked. The k6 script uses a seeded venue and does not change.
- **Dependencies:** none added.
