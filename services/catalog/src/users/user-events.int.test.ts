import { randomUUID } from 'node:crypto';
import { newEvent } from '@reservo/messaging';
import request from 'supertest';
import { ownerApi } from '../test-support/api.js';
import { eventPublisher, waitFor } from '../test-support/events.js';
import {
  type Infra,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from '../test-support/harness.js';

let infra: Infra;
let app: RunningApp;
let bus: Awaited<ReturnType<typeof eventPublisher>>;

beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra, { clock: () => new Date('2027-01-10T12:00:00Z'), background: true });
  bus = await eventPublisher(infra);
});
afterAll(async () => {
  await bus?.close();
  await app?.close();
  await infra?.stop();
});
beforeEach(() => resetDb(infra));

const blocked = (userId: string) => newEvent('user.blocked', 1, { userId });
const processed = (eventId: string) =>
  waitFor(
    async () =>
      (await infra.admin.query('SELECT 1 FROM inbox WHERE event_id = $1', [eventId])).rowCount ===
      1,
  );
const block = async (userId: string) => {
  const event = blocked(userId);
  await bus.publish(event);
  await processed(event.eventId);
  return event;
};

const state = async (venueId: string) =>
  (
    await infra.admin.query(
      'SELECT status, status_reason AS reason, revision FROM venues WHERE id = $1',
      [venueId],
    )
  ).rows[0] as { status: string; reason: string | null; revision: number };

const eventRevisions = async (venueId: string) =>
  (
    await infra.admin.query(
      `SELECT (payload->'data'->>'revision')::int AS revision FROM outbox
       WHERE type = 'venue.updated' AND payload->'data'->>'venueId' = $1 ORDER BY seq`,
      [venueId],
    )
  ).rows.map((r) => r.revision as number);

async function decide(venueId: string, action: string, reason?: string) {
  const req = request(app.url)
    .post(`/admin/venues/${venueId}/${action}`)
    .set('Authorization', `Bearer ${await app.token(randomUUID(), 'admin')}`);
  return reason === undefined ? req : req.send({ reason });
}

test('active venues are suspended, pending ones rejected, the rest and other owners unchanged', async () => {
  const owner = ownerApi(app);
  const active = await owner.venue();
  await owner.approve(active.id);
  const pending = await owner.venue();
  const suspended = await owner.venue();
  await owner.approve(suspended.id);
  await decide(suspended.id, 'suspend', 'Fake photos');
  const other = ownerApi(app);
  const theirs = await other.venue();
  await other.approve(theirs.id);
  const before = [await state(suspended.id), await state(theirs.id)];

  await block(owner.ownerId);

  expect(await state(active.id)).toEqual({
    status: 'suspended',
    reason: 'owner_blocked',
    revision: 3,
  });
  expect(await state(pending.id)).toEqual({
    status: 'rejected',
    reason: 'owner_blocked',
    revision: 2,
  });
  expect([await state(suspended.id), await state(theirs.id)]).toEqual(before);
  expect(await eventRevisions(active.id)).toEqual([1, 2, 3]);
  expect(await eventRevisions(pending.id)).toEqual([1, 2]);
  expect(await eventRevisions(suspended.id)).toEqual([1, 2, 3]);
  expect(await eventRevisions(theirs.id)).toEqual([1, 2]);
});

test('a redelivered block does not undo a restore', async () => {
  const owner = ownerApi(app);
  const venue = await owner.venue();
  await owner.approve(venue.id);
  const event = await block(owner.ownerId);
  expect((await decide(venue.id, 'restore')).status).toBe(200);

  await bus.publish(event);
  // A later event on the same queue proves the duplicate has been handled.
  await block(randomUUID());

  expect((await state(venue.id)).status).toBe('active');
});

test('user.unblocked changes nothing', async () => {
  const owner = ownerApi(app);
  const venue = await owner.venue();
  await owner.approve(venue.id);
  await block(owner.ownerId);
  const before = await state(venue.id);

  const unblocked = newEvent('user.unblocked', 1, { userId: owner.ownerId });
  await bus.publish(unblocked);
  await block(randomUUID());

  expect(await state(venue.id)).toEqual(before);
  const inbox = await infra.admin.query('SELECT 1 FROM inbox WHERE event_id = $1', [
    unblocked.eventId,
  ]);
  expect(inbox.rowCount).toBe(0);
});

test('a cached availability answer becomes 404 after the block', async () => {
  const owner = ownerApi(app);
  const venue = await owner.venue();
  await owner.approve(venue.id);
  const court = await owner.resource(venue.id);
  const service = await owner.service(venue.id, [court.id]);
  await owner.hours(venue.id);
  const availability = () =>
    request(app.url)
      .get(`/venues/${venue.id}/availability`)
      .query({ serviceId: service.id, from: '2027-01-15', to: '2027-01-15' });
  await availability().expect(200);

  await block(owner.ownerId);

  // The cache is invalidated after the commit that the inbox row shows.
  await waitFor(async () => (await availability()).status === 404);
});

describe('an approval that races with the block', () => {
  /** Waits until `n` statements are queued on a lock. */
  const queued = (n: number) =>
    waitFor(
      async () =>
        (
          await infra.admin.query(
            `SELECT 1 FROM pg_stat_activity WHERE datname = 'catalog' AND wait_event_type = 'Lock'`,
          )
        ).rowCount === n,
    );

  /**
   * Holds the venue row, queues `first` and then `second` behind it, and lets go. Postgres
   * grants the row in queue order, so the order of the two commits is fixed.
   */
  async function inOrder(venueId: string, first: () => unknown, second: () => unknown) {
    const holder = await infra.admin.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('SELECT 1 FROM venues WHERE id = $1 FOR UPDATE', [venueId]);
      await first();
      await queued(1);
      await second();
      await queued(2);
      await holder.query('COMMIT');
    } finally {
      holder.release();
    }
  }

  async function pendingVenue() {
    const owner = ownerApi(app);
    const venue = await owner.venue();
    return { owner, id: venue.id, event: blocked(owner.ownerId) };
  }

  test('approval commits first: the block suspends the venue', async () => {
    const { id, event } = await pendingVenue();
    let approval!: ReturnType<typeof decide>;
    await inOrder(
      id,
      () => {
        approval = decide(id, 'approve');
      },
      () => bus.publish(event),
    );
    expect((await approval).status).toBe(200);
    await processed(event.eventId);
    expect(await state(id)).toEqual({ status: 'suspended', reason: 'owner_blocked', revision: 3 });
  });

  test('block commits first: the approval gets 409', async () => {
    const { id, event } = await pendingVenue();
    let approval!: ReturnType<typeof decide>;
    await inOrder(
      id,
      () => bus.publish(event),
      () => {
        approval = decide(id, 'approve');
      },
    );
    expect((await approval).status).toBe(409);
    await processed(event.eventId);
    expect(await state(id)).toEqual({ status: 'rejected', reason: 'owner_blocked', revision: 2 });
  });
});
