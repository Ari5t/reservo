import request from 'supertest';
import { ALL_ROLES, type Route, routes } from './routes.js';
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
let created = 0;

/** Like POST /bookings will be: authenticated and idempotent, so keys are scoped per user. */
const authenticatedIdempotent: Route = {
  method: 'POST',
  path: '/test/items',
  upstream: 'auth',
  access: ALL_ROLES,
  idempotent: true,
  summary: 'test',
  tag: 'test',
  responses: { 201: { description: 'created' } },
};

beforeAll(async () => {
  [redis, stub] = await Promise.all([startRedis(), startStub()]);
  gateway = await startGateway({
    env: { AUTH_URL: stub.url, REDIS_URL: redis.url, UPSTREAM_TIMEOUT_MS: 2_000 },
    routes: [...routes, authenticatedIdempotent],
  });
});
afterAll(async () => {
  await gateway?.close();
  await Promise.all([stub?.close(), redis?.stop()]);
});
beforeEach(async () => {
  stub.received.length = 0;
  await redis.cli('FLUSHALL');
  // Each forwarded call "creates" something new, so a replay is distinguishable from a rerun.
  stub.handle((_req, res) => {
    created += 1;
    res.writeHead(201, { 'content-type': 'application/json', location: `/users/${created}` });
    res.end(JSON.stringify({ id: created }));
  });
});

const register = (key: string, body: object = { email: 'ann@example.com' }) =>
  request(gateway.url).post('/auth/register').set('idempotency-key', key).send(body);

test('a repeat returns the stored response and reaches the upstream once', async () => {
  const first = await register('k1').expect(201);
  const second = await register('k1').expect(201);
  expect(second.body).toEqual(first.body);
  expect(second.headers.location).toBe(first.headers.location);
  expect(second.headers['idempotent-replayed']).toBe('true');
  expect(first.headers['idempotent-replayed']).toBeUndefined();
  expect(stub.received).toHaveLength(1);
});

test('the same key with a different body is 422 and not forwarded', async () => {
  await register('k1').expect(201);
  const res = await register('k1', { email: 'bob@example.com' }).expect(422);
  expect(res.body).toMatchObject({ status: 422 });
  expect(stub.received).toHaveLength(1);
});

test('keys are scoped per caller', async () => {
  const userA = await signToken(gateway.privateKey, { sub: 'a' });
  const userB = await signToken(gateway.privateKey, { sub: 'b' });
  const as = (token: string) =>
    request(gateway.url)
      .post('/test/items')
      .set('authorization', `Bearer ${token}`)
      .set('idempotency-key', 'shared')
      .send({ name: 'same body' });
  const a = await as(userA).expect(201);
  const b = await as(userB).expect(201);
  expect(b.body).not.toEqual(a.body);
  expect(stub.received).toHaveLength(2);
  // ...and each user's own repeat is still replayed.
  expect((await as(userA).expect(201)).body).toEqual(a.body);
  expect(stub.received).toHaveLength(2);
});

test('a 5xx is not stored: the retry is forwarded again', async () => {
  stub.handle((_req, res) => {
    res.writeHead(503, { 'content-type': 'application/json' });
    res.end('{}');
  });
  await register('k2').expect(503);
  await register('k2').expect(503);
  expect(stub.received).toHaveLength(2);
});

test('a concurrent duplicate gets 409 while the first is in flight', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  stub.handle(async (_req, res) => {
    await gate;
    res.writeHead(201, { 'content-type': 'application/json' });
    res.end('{"id":"slow"}');
  });
  const first = register('k3');
  const firstDone = first.then((res) => res);
  // Wait until the first request reached the upstream, then send the duplicate.
  while (stub.received.length === 0) await new Promise((r) => setTimeout(r, 10));
  const duplicate = await register('k3').expect(409);
  expect(duplicate.body).toMatchObject({ status: 409 });
  release();
  expect((await firstDone).status).toBe(201);
  expect(stub.received).toHaveLength(1);
});

test('an invalid key is 400', async () => {
  await register('x'.repeat(256)).expect(400);
  expect(stub.received).toHaveLength(0);
});

test('token routes ignore the key and store nothing', async () => {
  for (let i = 0; i < 2; i++) {
    await request(gateway.url)
      .post('/auth/login')
      .set('idempotency-key', 'k4')
      .send({})
      .expect(201);
  }
  expect(stub.received).toHaveLength(2);
  expect(await redis.cli('KEYS', 'idem:*')).toBe('');
});
