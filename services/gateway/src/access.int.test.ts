import { randomUUID } from 'node:crypto';
import { userRoles } from '@reservo/contracts';
import request from 'supertest';
import { type Route, routes } from './routes.js';
import { signToken } from './test-support/keys.js';
import {
  type RunningGateway,
  startGateway,
  startRedis,
  startStub,
  type StubUpstream,
  type TestRedis,
} from './test-support/harness.js';

let redis: TestRedis;
let stub: StubUpstream;
let gateway: RunningGateway;

const ownerOnly: Route = {
  method: 'GET',
  path: '/test/owner-only',
  upstream: 'auth',
  access: ['owner'],
  summary: 'test',
  tag: 'test',
  responses: { 200: { description: 'ok' } },
};

beforeAll(async () => {
  [redis, stub] = await Promise.all([startRedis(), startStub()]);
  gateway = await startGateway({
    env: {
      AUTH_URL: stub.url,
      CATALOG_URL: stub.url,
      BOOKING_URL: stub.url,
      PAYMENTS_URL: stub.url,
      REDIS_URL: redis.url,
    },
    routes: [...routes, ownerOnly],
  });
});
afterAll(async () => {
  await gateway?.close();
  await Promise.all([stub?.close(), redis?.stop()]);
});
beforeEach(() => {
  stub.received.length = 0;
});

test('no token → 401 problem+json, upstream untouched', async () => {
  const res = await request(gateway.url).get('/auth/me').expect(401);
  expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
  expect(res.body).toMatchObject({ status: 401, requestId: res.headers['x-request-id'] });
  expect(stub.received).toHaveLength(0);
});

test('wrong role → 403, upstream untouched', async () => {
  const token = await signToken(gateway.privateKey, { role: 'client' });
  await request(gateway.url)
    .get('/test/owner-only')
    .set('authorization', `Bearer ${token}`)
    .expect(403);
  expect(stub.received).toHaveLength(0);
});

test('allowed role is forwarded with the Authorization header unchanged', async () => {
  const token = await signToken(gateway.privateKey, { role: 'owner' });
  await request(gateway.url)
    .get('/test/owner-only')
    .set('authorization', `Bearer ${token}`)
    .expect(200);
  expect(stub.received[0]?.headers.authorization).toBe(`Bearer ${token}`);
});

test('a client token on POST /venues → 403, Catalog untouched', async () => {
  const token = await signToken(gateway.privateKey, { role: 'client' });
  await request(gateway.url)
    .post('/venues')
    .set('authorization', `Bearer ${token}`)
    .send({ name: 'X', category: 'padel', timeZone: 'Europe/Lisbon', currency: 'EUR' })
    .expect(403);
  expect(stub.received).toHaveLength(0);
});

test("a client token on an owner's venue bookings → 403, Booking untouched", async () => {
  const token = await signToken(gateway.privateKey, { role: 'client' });
  await request(gateway.url)
    .get(`/owner/venues/${randomUUID()}/bookings`)
    .set('authorization', `Bearer ${token}`)
    .expect(403);
  expect(stub.received).toHaveLength(0);
});

test('an owner token on it is forwarded to Booking with the query string', async () => {
  const token = await signToken(gateway.privateKey, { role: 'owner' });
  const venueId = randomUUID();
  await request(gateway.url)
    .get(`/owner/venues/${venueId}/bookings?limit=5`)
    .set('authorization', `Bearer ${token}`)
    .expect(200);
  expect(stub.received.at(-1)).toMatchObject({
    url: `/owner/venues/${venueId}/bookings?limit=5`,
    headers: { authorization: `Bearer ${token}` },
  });
});

const OWNER_CANCEL = ['post', '/owner/venues/v1/bookings/b1/cancel'] as const;
const STAFF_ROUTES = [
  ['get', '/admin/venues/v1/bookings'],
  ['post', '/admin/venues/v1/bookings/b1/cancel'],
  ['post', '/admin/venues/v1/bookings/cancel'],
] as const;

test.each(userRoles)('%s reaches exactly the cancellation routes of its role', async (role) => {
  const token = await signToken(gateway.privateKey, { role });
  for (const [method, path] of [OWNER_CANCEL, ...STAFF_ROUTES]) {
    const allowed =
      path === OWNER_CANCEL[1] ? role === 'owner' : role === 'superadmin' || role === 'admin';
    stub.received.length = 0;
    await request(gateway.url)
      [method](path)
      .set('authorization', `Bearer ${token}`)
      .expect(allowed ? 200 : 403);
    expect(stub.received.map((r) => r.url)).toEqual(allowed ? [path] : []);
  }
});

test('public catalog reads are forwarded with the query string', async () => {
  await request(gateway.url).get('/venues?category=padel&limit=2').expect(200);
  expect(stub.received.at(-1)).toMatchObject({
    method: 'GET',
    url: '/venues?category=padel&limit=2',
  });
});

test('an owner token on POST /bookings → 403, Booking untouched', async () => {
  const token = await signToken(gateway.privateKey, { role: 'owner' });
  await request(gateway.url)
    .post('/bookings')
    .set('authorization', `Bearer ${token}`)
    .set('idempotency-key', 'k1')
    .send({})
    .expect(403);
  expect(stub.received).toHaveLength(0);
});

test('a client token on the Booking routes is forwarded to Booking', async () => {
  const token = await signToken(gateway.privateKey, { role: 'client' });
  for (const [method, path] of [
    ['get', '/bookings?limit=2'],
    ['get', '/bookings/2f2e8cf0-0000-4000-8000-000000000000'],
    ['post', '/bookings/2f2e8cf0-0000-4000-8000-000000000000/cancel'],
  ] as const) {
    await request(gateway.url)[method](path).set('authorization', `Bearer ${token}`).expect(200);
    expect(stub.received.at(-1)).toMatchObject({ method: method.toUpperCase(), url: path });
  }
});

test('the embedding list is read without a token', async () => {
  await request(gateway.url).get('/venues/v1/embed').expect(200);
  expect(stub.received.map((r) => [r.method, r.url])).toEqual([['GET', '/venues/v1/embed']]);
});

test.each(userRoles)('%s changes the embedding list only as an owner', async (role) => {
  const token = await signToken(gateway.privateKey, { role });
  await request(gateway.url)
    .put('/venues/v1/embed')
    .set('authorization', `Bearer ${token}`)
    .send({ origins: [] })
    .expect(role === 'owner' ? 200 : 403);
  expect(stub.received).toHaveLength(role === 'owner' ? 1 : 0);
});
