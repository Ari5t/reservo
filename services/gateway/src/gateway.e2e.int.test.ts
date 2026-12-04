import { randomUUID } from 'node:crypto';
import {
  type Infra,
  resetDb,
  type RunningApp,
  seed,
  startApp,
  startInfra,
} from '@reservo/auth/testing';
import request from 'supertest';
import { type Route, routes } from './routes.js';
import {
  type RunningGateway,
  startGateway,
  startRedis,
  type TestRedis,
} from './test-support/harness.js';

// The "done when" checks: real Auth (Postgres, migrations, seed) and Redis behind the gateway.
// Log hygiene is tested in logs.int.test.ts: nestjs-pino keeps one logger per process, so with
// Auth started first, the gateway's own logging config would not be the one under test.
const SEED_ENV = {
  SEED_CLIENT_PASSWORD: 'seed-client-password',
  SEED_OWNER_PASSWORD: 'seed-owner-password',
  SEED_OPERATOR_PASSWORD: 'seed-operator-password',
};

let infra: Infra;
let redis: TestRedis;
let auth: RunningApp;
let gateway: RunningGateway;

/** GET /auth/me restricted to owners, so a real client token gets 403 at the gateway. */
const ownerOnlyRoutes: Route[] = routes.map((route) =>
  route.path === '/auth/me' ? { ...route, access: ['owner'] } : route,
);

beforeAll(async () => {
  [infra, redis] = await Promise.all([startInfra(), startRedis()]);
  auth = await startApp(infra);
  gateway = await startGateway({
    env: { AUTH_URL: auth.url, REDIS_URL: redis.url },
    routes: ownerOnlyRoutes,
    keys: {
      privateKey: auth.config.AUTH_JWT_PRIVATE_KEY,
      publicKey: auth.config.AUTH_JWT_PUBLIC_KEY,
    },
  });
});
afterAll(async () => {
  await Promise.all([gateway?.close(), auth?.close()]);
  await Promise.all([infra?.stop(), redis?.stop()]);
});
beforeEach(async () => {
  await resetDb(infra);
  await redis.cli('FLUSHALL');
});

async function login(email: string, password: string) {
  const res = await request(gateway.url).post('/auth/login').send({ email, password }).expect(200);
  return res.body as { accessToken: string; refreshToken: string };
}

const usersCount = async () =>
  Number((await infra.admin.query<{ n: string }>('SELECT count(*) AS n FROM users')).rows[0]?.n);

test('no token → 401 problem+json', async () => {
  const res = await request(gateway.url).get('/auth/me').expect(401);
  expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
  expect(res.body).toMatchObject({ status: 401, requestId: res.headers['x-request-id'] });
});

test('wrong role → 403, allowed role → 200 from Auth', async () => {
  await seed(auth.config, SEED_ENV);
  const client = await login('client@reservo.local', SEED_ENV.SEED_CLIENT_PASSWORD);
  const owner = await login('owner@reservo.local', SEED_ENV.SEED_OWNER_PASSWORD);

  const denied = await request(gateway.url)
    .get('/auth/me')
    .set('authorization', `Bearer ${client.accessToken}`)
    .expect(403);
  expect(denied.body).toMatchObject({ status: 403 });

  const allowed = await request(gateway.url)
    .get('/auth/me')
    .set('authorization', `Bearer ${owner.accessToken}`)
    .expect(200);
  expect(allowed.body).toMatchObject({ email: 'owner@reservo.local', role: 'owner' });
});

test('repeated POST with one Idempotency-Key → same response, one user', async () => {
  const key = randomUUID();
  const body = { email: 'ann@example.com', password: 'correct-horse-battery' };
  const first = await request(gateway.url)
    .post('/auth/register')
    .set('idempotency-key', key)
    .send(body)
    .expect(201);
  const second = await request(gateway.url)
    .post('/auth/register')
    .set('idempotency-key', key)
    .send(body)
    .expect(201);
  expect(second.body).toEqual(first.body);
  expect(second.headers['idempotent-replayed']).toBe('true');
  expect(await usersCount()).toBe(1);

  // Without the gateway's replay this would have been Auth's 409.
  const reused = await request(gateway.url)
    .post('/auth/register')
    .set('idempotency-key', key)
    .send({ ...body, email: 'bob@example.com' })
    .expect(422);
  expect(reused.body).toMatchObject({ status: 422 });
  expect(await usersCount()).toBe(1);
});

test('an Auth validation error arrives as 400 problem+json naming the field', async () => {
  const res = await request(gateway.url)
    .post('/auth/register')
    .send({ email: 'ann@example.com', password: 'short1' })
    .expect(400);
  expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
  expect(res.body.errors).toEqual([expect.objectContaining({ field: 'password' })]);
});

test('GET /openapi.json serves the document', async () => {
  const res = await request(gateway.url).get('/openapi.json').expect(200);
  expect(res.body.openapi).toBe('3.1.0');
  expect(Object.keys(res.body.paths)).toContain('/auth/me');
});
