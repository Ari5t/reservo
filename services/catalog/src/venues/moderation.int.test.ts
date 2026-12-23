import { randomUUID } from 'node:crypto';
import type { UserRole } from '@reservo/contracts';
import request from 'supertest';
import { ownerApi } from '../test-support/api.js';
import {
  type Infra,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from '../test-support/harness.js';

let infra: Infra;
let app: RunningApp;
const NOW = new Date('2027-01-10T12:00:00Z');

beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra, { clock: () => NOW });
});
afterAll(async () => {
  await app?.close();
  await infra?.stop();
});
beforeEach(() => resetDb(infra));

const as = (role: UserRole) => {
  const send = async (method: 'get' | 'post', path: string, body?: object) => {
    const req = request(app.url)
      [method](path)
      .set('Authorization', `Bearer ${await app.token(randomUUID(), role)}`);
    return body ? req.send(body) : req;
  };
  return {
    get: (path: string) => send('get', path),
    post: (path: string, body?: object) => send('post', path, body),
    decide: (venueId: string, action: string, reason?: string) =>
      send(
        'post',
        `/admin/venues/${venueId}/${action}`,
        reason === undefined ? undefined : { reason },
      ),
  };
};

const row = async (venueId: string) =>
  (
    await infra.admin.query(
      'SELECT status, status_reason AS "statusReason", revision FROM venues WHERE id = $1',
      [venueId],
    )
  ).rows[0] as { status: string; statusReason: string | null; revision: number };

const revisions = async (venueId: string) =>
  (
    await infra.admin.query(
      `SELECT (payload->'data'->>'revision')::int AS revision FROM outbox
       WHERE type = 'venue.updated' AND payload->'data'->>'venueId' = $1 ORDER BY seq`,
      [venueId],
    )
  ).rows.map((r) => r.revision as number);

const listed = async () =>
  (await request(app.url).get('/venues').expect(200)).body.items.map((v: { id: string }) => v.id);

/** A venue of a fresh owner, brought to `status` through the API. */
async function venueIn(status: 'pending' | 'active' | 'rejected' | 'suspended') {
  const owner = ownerApi(app);
  const venue = await owner.venue();
  if (status === 'active' || status === 'suspended') await owner.approve(venue.id);
  if (status === 'rejected') {
    await as('moderator').decide(venue.id, 'reject', 'No address');
  }
  if (status === 'suspended') await as('admin').decide(venue.id, 'suspend', 'Fake photos');
  expect((await row(venue.id)).status).toBe(status);
  return { owner, id: venue.id };
}

describe('a new venue', () => {
  test('is pending, without a reason, and not public', async () => {
    const owner = ownerApi(app);
    const venue = await owner.venue();
    expect(venue).toMatchObject({ status: 'pending', statusReason: null });
    await request(app.url).get(`/venues/${venue.id}`).expect(404);
    expect(await listed()).toEqual([]);
  });

  test('pending, rejected and suspended venues are neither listed nor readable', async () => {
    for (const status of ['pending', 'rejected', 'suspended'] as const) {
      const { id } = await venueIn(status);
      await request(app.url).get(`/venues/${id}`).expect(404);
    }
    expect(await listed()).toEqual([]);
  });
});

describe('approve and reject', () => {
  test('an approved venue becomes public, with one event at the next revision', async () => {
    const { id } = await venueIn('pending');
    const res = await as('moderator').decide(id, 'approve');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, status: 'active', statusReason: null, revision: 2 });
    expect(await listed()).toEqual([id]);
    expect(await revisions(id)).toEqual([1, 2]);
  });

  test('the owner reads the status and the reason of a rejected venue', async () => {
    const { owner, id } = await venueIn('pending');
    const res = await as('moderator').decide(id, 'reject', '  The address is missing ');
    expect(res.status).toBe(200);
    const own = await owner.send('get', `/owner/venues/${id}`);
    expect(own.body).toMatchObject({
      status: 'rejected',
      statusReason: 'The address is missing',
    });
    await request(app.url).get(`/venues/${id}`).expect(404);
  });

  test('two moderators at once: one decides, the other gets 409', async () => {
    const { id } = await venueIn('pending');
    const [approve, reject] = await Promise.all([
      as('moderator').decide(id, 'approve'),
      as('moderator').decide(id, 'reject', 'No address'),
    ]);
    expect([approve.status, reject.status].sort()).toEqual([200, 409]);
    expect((await row(id)).status).toBe(approve.status === 200 ? 'active' : 'rejected');
    expect(await revisions(id)).toEqual([1, 2]);
  });
});

describe('suspend and restore', () => {
  test('a suspended venue leaves the list and the owner sees why; restore brings it back', async () => {
    const { owner, id } = await venueIn('active');
    const suspended = await as('admin').decide(id, 'suspend', 'Fake photos');
    expect(suspended.status).toBe(200);
    expect(await listed()).toEqual([]);
    const own = await owner.send('get', `/owner/venues/${id}`);
    expect(own.body).toMatchObject({ status: 'suspended', statusReason: 'Fake photos' });

    const restored = await as('superadmin').decide(id, 'restore');
    expect(restored.status).toBe(200);
    expect(restored.body).toMatchObject({ status: 'active', statusReason: null });
    expect(await listed()).toEqual([id]);
    expect(await revisions(id)).toEqual([1, 2, 3, 4]);
  });

  test('a suspension makes a cached availability answer stale', async () => {
    const { owner, id } = await venueIn('active');
    const court = await owner.resource(id);
    const service = await owner.service(id, [court.id]);
    await owner.hours(id);
    const availability = () =>
      request(app.url)
        .get(`/venues/${id}/availability`)
        .query({ serviceId: service.id, from: '2027-01-15', to: '2027-01-15' });
    await availability().expect(200);
    await as('admin').decide(id, 'suspend', 'Fake photos');
    await availability().expect(404);
  });

  test('a moderator cannot suspend or restore', async () => {
    const active = await venueIn('active');
    const suspended = await venueIn('suspended');
    expect((await as('moderator').decide(active.id, 'suspend', 'x')).status).toBe(403);
    expect((await as('moderator').decide(suspended.id, 'restore')).status).toBe(403);
    expect((await row(active.id)).status).toBe('active');
    expect((await row(suspended.id)).status).toBe('suspended');
  });
});

describe('invalid moderation requests', () => {
  /** The request leaves the venue and the outbox as they were. */
  async function unchanged(venueId: string, send: () => Promise<{ status: number }>) {
    const before = [await row(venueId), await revisions(venueId)];
    const res = await send();
    expect([await row(venueId), await revisions(venueId)]).toEqual(before);
    return res;
  }

  test.each([
    ['rejected', 'approve'],
    ['active', 'approve'],
    ['pending', 'suspend'],
    ['pending', 'restore'],
  ] as const)('a %s venue cannot get %s: 409', async (status, action) => {
    const { id } = await venueIn(status);
    const reason = action === 'suspend' ? 'x' : undefined;
    const res = await unchanged(id, () => as('admin').decide(id, action, reason));
    expect(res.status).toBe(409);
  });

  test.each(['   ', 'x'.repeat(501)])('reason %# is 400 naming reason', async (reason) => {
    const { id } = await venueIn('pending');
    const res = await unchanged(id, () => as('moderator').decide(id, 'reject', reason));
    expect(res.status).toBe(400);
    expect((res as request.Response).body.errors).toEqual([
      expect.objectContaining({ field: 'reason' }),
    ]);
  });

  test('archived, unknown and malformed ids are 404', async () => {
    const { owner, id } = await venueIn('pending');
    await owner.send('post', `/venues/${id}/archive`);
    const res = await unchanged(id, () => as('moderator').decide(id, 'approve'));
    expect(res.status).toBe(404);
    for (const unknown of [randomUUID(), 'not-a-uuid']) {
      expect((await as('moderator').decide(unknown, 'approve')).status).toBe(404);
      expect((await as('moderator').get(`/admin/venues/${unknown}`)).status).toBe(404);
    }
    expect((await as('moderator').get(`/admin/venues/${id}`)).status).toBe(404);
  });
});

describe('staff venue list and read', () => {
  test('the moderation queue holds pending venues only, oldest first', async () => {
    const older = await venueIn('pending');
    await venueIn('active');
    const newer = await venueIn('pending');
    const res = await as('moderator').get('/admin/venues?status=pending');
    expect(res.status).toBe(200);
    expect(res.body.items.map((v: { id: string }) => v.id)).toEqual([older.id, newer.id]);
    expect(res.body.items[0]).toEqual({
      id: older.id,
      name: 'Padel Club',
      category: 'padel',
      timeZone: 'Europe/Lisbon',
      currency: 'EUR',
      attributes: {},
      ownerId: older.owner.ownerId,
      status: 'pending',
      statusReason: null,
      createdAt: expect.any(String),
    });
  });

  test('pages cover each venue once; archived venues are left out', async () => {
    const ids = [];
    for (let i = 0; i < 3; i += 1) ids.push((await venueIn('pending')).id);
    const archived = await venueIn('pending');
    await archived.owner.send('post', `/venues/${archived.id}/archive`);
    const first = await as('admin').get('/admin/venues?limit=2');
    const second = await as('admin').get(
      `/admin/venues?limit=2&cursor=${first.body.nextCursor as string}`,
    );
    expect([...first.body.items, ...second.body.items].map((v) => v.id)).toEqual(ids);
    expect(second.body.nextCursor).toBeNull();
    expect((await as('admin').get('/admin/venues?cursor=garbage')).status).toBe(400);
    expect((await as('admin').get('/admin/venues?status=draft')).status).toBe(400);
  });

  test.each(['owner', 'client', 'operator'] as const)('%s gets 403', async (role) => {
    const { id } = await venueIn('pending');
    expect((await as(role).get('/admin/venues')).status).toBe(403);
    expect((await as(role).get(`/admin/venues/${id}`)).status).toBe(403);
    expect((await as(role).decide(id, 'approve')).status).toBe(403);
  });

  test('a pending venue reads with its court, service and owner id', async () => {
    const { owner, id } = await venueIn('pending');
    const court = await owner.resource(id);
    const service = await owner.service(id, [court.id]);
    const res = await as('moderator').get(`/admin/venues/${id}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'pending',
      ownerId: owner.ownerId,
      resources: [{ id: court.id }],
      services: [{ id: service.id }],
    });
  });
});

describe('owner resubmits', () => {
  test('fixes and resubmits a rejected venue, which returns to the queue', async () => {
    const { owner, id } = await venueIn('rejected');
    const update = await owner.send('patch', `/venues/${id}`, { name: 'Fixed' });
    expect(update.body).toMatchObject({ status: 'rejected', statusReason: 'No address' });
    const res = await owner.send('post', `/venues/${id}/resubmit`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Fixed', status: 'pending', statusReason: null });
    const queue = await as('moderator').get('/admin/venues?status=pending');
    expect(queue.body.items.map((v: { id: string }) => v.id)).toEqual([id]);
    expect(await revisions(id)).toEqual([1, 2, 3, 4]);
  });

  test.each(['pending', 'active', 'suspended'] as const)('a %s venue: 409', async (status) => {
    const { owner, id } = await venueIn(status);
    expect((await owner.send('post', `/venues/${id}/resubmit`)).status).toBe(409);
    expect((await row(id)).status).toBe(status);
  });

  test("another owner's venue: 404, and it stays rejected", async () => {
    const { id } = await venueIn('rejected');
    expect((await ownerApi(app).send('post', `/venues/${id}/resubmit`)).status).toBe(404);
    expect((await row(id)).status).toBe('rejected');
  });
});
