import { randomUUID } from 'node:crypto';
import { userRoles } from '@reservo/contracts';
import request from 'supertest';
import { signToken } from './test-support/keys.js';
import {
  type RunningGateway,
  type StubHandler,
  startGateway,
  startRedis,
  startStub,
  type StubUpstream,
  type TestRedis,
} from './test-support/harness.js';

const PARTS = ['users', 'venues', 'bookings', 'payments'] as const;
const STAFF = ['superadmin', 'admin', 'moderator'];

let redis: TestRedis;
let stubs: StubUpstream[];
let gateway: RunningGateway;
let env: Record<string, string | number>;

const answer =
  (status: number, body: string, contentType = 'application/json'): StubHandler =>
  (_req, res) => {
    res.writeHead(status, { 'content-type': contentType });
    res.end(body);
  };

beforeAll(async () => {
  redis = await startRedis();
  stubs = await Promise.all(PARTS.map(() => startStub()));
  env = {
    AUTH_URL: stubs[0]!.url,
    CATALOG_URL: stubs[1]!.url,
    BOOKING_URL: stubs[2]!.url,
    PAYMENTS_URL: stubs[3]!.url,
    REDIS_URL: redis.url,
    UPSTREAM_TIMEOUT_MS: 500,
  };
  gateway = await startGateway({ env });
});
afterAll(async () => {
  await gateway?.close();
  await Promise.all([...(stubs ?? []).map((stub) => stub.close()), redis?.stop()]);
});
beforeEach(() => {
  stubs.forEach((stub, i) => {
    stub.received.length = 0;
    stub.handle(answer(200, JSON.stringify({ from: PARTS[i] })));
  });
});

const ALL = Object.fromEntries(PARTS.map((part) => [part, { from: part }]));

const get = async (path: string, role = 'admin', url = gateway.url) =>
  request(url)
    .get(path)
    .set('authorization', `Bearer ${await signToken(gateway.privateKey, { role })}`);

test('every service gets the query and the token; the answers come back as parts', async () => {
  const token = await signToken(gateway.privateKey, { role: 'moderator' });
  const res = await request(gateway.url)
    .get('/admin/stats?days=7')
    .set('authorization', `Bearer ${token}`)
    .expect(200);
  expect(res.body).toEqual(ALL);
  for (const stub of stubs) {
    expect(stub.received).toHaveLength(1);
    expect(stub.received[0]).toMatchObject({
      url: '/admin/stats?days=7',
      headers: { authorization: `Bearer ${token}` },
    });
  }
});

test.each(userRoles)('%s reaches exactly the statistics of its role', async (role) => {
  const staff = STAFF.includes(role);
  expect((await get('/admin/stats', role)).status).toBe(staff ? 200 : 403);
  expect(stubs.map((s) => s.received.length)).toEqual(staff ? [1, 1, 1, 1] : [0, 0, 0, 0]);

  stubs.forEach((stub) => (stub.received.length = 0));
  const owner = role === 'owner';
  const res = await get('/owner/stats?days=90', role);
  expect(res.status).toBe(owner ? 200 : 403);
  expect(stubs.map((s) => s.received.length)).toEqual(owner ? [0, 0, 1, 0] : [0, 0, 0, 0]);
  if (owner) {
    expect(res.body).toEqual({ from: 'bookings' });
    expect(stubs[2]!.received[0]?.url).toBe('/owner/stats?days=90');
  }
});

test('a service that cannot be reached leaves its part empty and is named in the log', async () => {
  const partial = await startGateway({
    env: { ...env, PAYMENTS_URL: 'http://127.0.0.1:1' },
    keys: { privateKey: gateway.privateKey, publicKey: gateway.config.AUTH_JWT_PUBLIC_KEY },
  });
  try {
    const res = await get('/admin/stats', 'admin', partial.url);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...ALL, payments: null });
    // nestjs-pino logs outside a request into the first app's capture.
    expect(gateway.logs.text + partial.logs.text).toContain('no payments part from payments');
  } finally {
    await partial.close();
  }
});

test('a hanging service leaves its part empty after the timeout', async () => {
  stubs[1]!.handle(() => {});
  const res = await get('/admin/stats');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ ...ALL, venues: null });
});

test.each([
  ['fails', answer(500, '{}')],
  ['sends a body that is not JSON', answer(200, '<html>', 'text/html')],
])('a service that %s leaves its part empty', async (_what, handler) => {
  stubs[2]!.handle(handler);
  const res = await get('/admin/stats');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ ...ALL, bookings: null });
});

test('a refusal is returned instead of any statistics, even beside a failing part', async () => {
  stubs[0]!.handle(answer(403, JSON.stringify({ message: 'Forbidden' })));
  stubs[1]!.handle(answer(500, '{}'));
  const res = await get('/admin/stats', 'moderator');
  expect(res.status).toBe(403);
  expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
  expect(res.body).toMatchObject({ status: 403, detail: 'Forbidden' });
  expect(JSON.stringify(res.body)).not.toContain('from');
});

test('one request counts once against the user limit', async () => {
  const limited = await startGateway({
    env: { ...env, RATE_LIMIT_USER_MAX: 2 },
    keys: { privateKey: gateway.privateKey, publicKey: gateway.config.AUTH_JWT_PUBLIC_KEY },
  });
  try {
    const token = await signToken(gateway.privateKey, { sub: randomUUID(), role: 'admin' });
    const statuses = [];
    for (let i = 0; i < 3; i++) {
      const res = await request(limited.url)
        .get('/admin/stats')
        .set('authorization', `Bearer ${token}`);
      statuses.push(res.status);
    }
    expect(statuses).toEqual([200, 200, 429]);
  } finally {
    await limited.close();
  }
});
