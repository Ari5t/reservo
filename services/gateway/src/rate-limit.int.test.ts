import request from 'supertest';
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
const gateways: RunningGateway[] = [];

beforeAll(async () => {
  [redis, stub] = await Promise.all([startRedis(), startStub()]);
});
afterAll(async () => {
  await Promise.all(gateways.map((g) => g.close()));
  await Promise.all([stub?.close(), redis?.stop()]);
});
beforeEach(async () => {
  stub.received.length = 0;
  await redis.cli('FLUSHALL');
});

async function gateway(env: Record<string, string | number>) {
  const started = await startGateway({ env: { AUTH_URL: stub.url, REDIS_URL: redis.url, ...env } });
  gateways.push(started);
  return started;
}

test('the request over the IP limit gets 429 with Retry-After and is not forwarded', async () => {
  const g = await gateway({ RATE_LIMIT_IP_MAX: 5 });
  for (let i = 0; i < 5; i++) await request(g.url).post('/auth/login').send({}).expect(200);
  const res = await request(g.url).post('/auth/login').send({}).expect(429);
  expect(Number(res.headers['retry-after'])).toBeGreaterThanOrEqual(1);
  expect(Number(res.headers['retry-after'])).toBeLessThanOrEqual(60);
  expect(res.body).toMatchObject({ status: 429 });
  expect(stub.received).toHaveLength(5);
});

test('X-Forwarded-For is ignored without trusted proxies', async () => {
  const g = await gateway({ RATE_LIMIT_IP_MAX: 2, GATEWAY_TRUST_PROXY: 0 });
  await request(g.url).post('/auth/login').send({}).expect(200);
  await request(g.url).post('/auth/login').send({}).expect(200);
  await request(g.url)
    .post('/auth/login')
    .set('x-forwarded-for', '203.0.113.9')
    .send({})
    .expect(429);
});

test('X-Forwarded-For is honoured with one trusted hop', async () => {
  const g = await gateway({ RATE_LIMIT_IP_MAX: 2, GATEWAY_TRUST_PROXY: 1 });
  for (let i = 0; i < 2; i++) {
    await request(g.url)
      .post('/auth/login')
      .set('x-forwarded-for', '203.0.113.1')
      .send({})
      .expect(200);
  }
  await request(g.url)
    .post('/auth/login')
    .set('x-forwarded-for', '203.0.113.1')
    .send({})
    .expect(429);
  await request(g.url)
    .post('/auth/login')
    .set('x-forwarded-for', '203.0.113.2')
    .send({})
    .expect(200);
});

test('the per-user limit applies across client IPs', async () => {
  const g = await gateway({
    RATE_LIMIT_USER_MAX: 3,
    RATE_LIMIT_IP_MAX: 100,
    GATEWAY_TRUST_PROXY: 1,
  });
  const token = await signToken(g.privateKey, { sub: 'user-1' });
  const call = (ip: string) =>
    request(g.url)
      .get('/auth/me')
      .set('authorization', `Bearer ${token}`)
      .set('x-forwarded-for', ip);
  await call('203.0.113.1').expect(200);
  await call('203.0.113.2').expect(200);
  await call('203.0.113.1').expect(200);
  await call('203.0.113.2').expect(429);
});
