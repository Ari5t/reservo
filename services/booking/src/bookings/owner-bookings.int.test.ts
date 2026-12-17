import { randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  type Infra,
  movableClock,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from '../test-support/harness.js';

const clock = movableClock('2027-01-14T12:00:00Z');
let infra: Infra;
let app: RunningApp;

beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra, { clock });
}, 120_000);
afterAll(async () => {
  await app?.close();
  await infra?.stop();
});
beforeEach(() => resetDb(infra));

const [owner, venueId, serviceId] = [randomUUID(), randomUUID(), randomUUID()];

/** Inserts a booking for the venue straight into the table; `start` is an ISO instant. */
async function insert(start: string, status = 'confirmed', venue = venueId): Promise<string> {
  const end = new Date(Date.parse(start) + 3_600_000).toISOString();
  const { rows } = await infra.admin.query(
    `INSERT INTO bookings (user_id, venue_id, service_id, resource_id, period, status, price,
       currency, idempotency_key, request_hash, created_at, updated_at)
     VALUES ($1, $2, $3, $4, tstzrange($5, $6), $7, 2400, 'EUR', $8, 'h', now(), now())
     RETURNING id`,
    [randomUUID(), venue, serviceId, randomUUID(), start, end, status, randomUUID()],
  );
  return rows[0].id;
}
const list = async (sub: string, role: 'owner' | 'client', query = '', venue = venueId) =>
  request(app.url)
    .get(`/owner/venues/${venue}/bookings${query}`)
    .set('Authorization', `Bearer ${await app.token(sub, role)}`);
const ids = (res: request.Response) => res.body.items.map((b: { id: string }) => b.id);

test('upcoming bookings come in start order with every status, without past ones', async () => {
  infra.catalog.own(venueId, owner);
  const evening = await insert('2027-01-15T18:00:00Z', 'confirmed');
  const morning = await insert('2027-01-15T10:00:00Z', 'held');
  await insert('2027-01-13T18:00:00Z');
  await insert('2027-01-15T12:00:00Z', 'cancelled', randomUUID());
  const res = await list(owner, 'owner');
  expect(res.status).toBe(200);
  expect(ids(res)).toEqual([morning, evening]);
  expect(res.body.items.map((b: { status: string }) => b.status)).toEqual(['held', 'confirmed']);
  expect(res.body.items[0]).not.toHaveProperty('userId');
  expect(infra.catalog.requests.at(-1)).toBe(`/owner/venues/${venueId}`);
});

test('from moves the lower bound', async () => {
  infra.catalog.own(venueId, owner);
  const late = await insert('2027-01-15T18:00:00Z');
  await insert('2027-01-15T10:00:00Z');
  const res = await list(owner, 'owner', '?from=2027-01-15T12:00:00Z');
  expect(ids(res)).toEqual([late]);
});

test('paging 3 bookings with limit 2 gives the two earliest, then the third and no cursor', async () => {
  infra.catalog.own(venueId, owner);
  const all = [
    await insert('2027-01-15T10:00:00Z'),
    await insert('2027-01-15T11:00:00Z'),
    await insert('2027-01-15T12:00:00Z'),
  ];
  const first = await list(owner, 'owner', '?limit=2');
  expect(ids(first)).toEqual(all.slice(0, 2));
  expect(first.body.nextCursor).toEqual(expect.any(String));
  const second = await list(owner, 'owner', `?limit=2&cursor=${first.body.nextCursor}`);
  expect(ids(second)).toEqual([all[2]]);
  expect(second.body.nextCursor).toBeNull();
});

test('bookings starting at the same instant still page without repeats', async () => {
  infra.catalog.own(venueId, owner);
  const all = [
    await insert('2027-01-15T10:00:00Z'),
    await insert('2027-01-15T10:00:00Z'),
    await insert('2027-01-15T10:00:00Z'),
  ];
  const first = await list(owner, 'owner', '?limit=2');
  const second = await list(owner, 'owner', `?limit=2&cursor=${first.body.nextCursor}`);
  expect([...ids(first), ...ids(second)].sort()).toEqual([...all].sort());
});

test('a client token is 403 and Catalog is not asked', async () => {
  infra.catalog.own(venueId, owner);
  const before = infra.catalog.requests.length;
  expect((await list(owner, 'client')).status).toBe(403);
  expect(infra.catalog.requests).toHaveLength(before);
});

test("someone else's venue and an unknown one are 404", async () => {
  infra.catalog.own(venueId, randomUUID());
  await insert('2027-01-15T10:00:00Z');
  expect((await list(owner, 'owner')).status).toBe(404);
  expect((await list(owner, 'owner', '', randomUUID())).status).toBe(404);
});

test.each([
  ['an error', { status: 500 }],
  ['no answer', { status: 200, hang: true }],
])(
  'Catalog down (%s) is 503 and no bookings leave',
  async (_name, answer) => {
    await insert('2027-01-15T10:00:00Z');
    infra.catalog.respondOwner(answer);
    const res = await list(owner, 'owner');
    expect(res.status).toBe(503);
    expect(res.body.items).toBeUndefined();
  },
  15_000,
);

test.each(['limit=0', 'cursor=junk', 'from=2027-01-15'])('a bad query %s is 400', async (query) => {
  infra.catalog.own(venueId, owner);
  expect((await list(owner, 'owner', `?${query}`)).status).toBe(400);
});
