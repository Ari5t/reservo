import request from 'supertest';
import {
  type RunningGateway,
  startGateway,
  startStub,
  type StubUpstream,
} from './test-support/harness.js';

// One gateway per file: log assertions need it (see startGateway).
let stub: StubUpstream;
let gateway: RunningGateway;

beforeAll(async () => {
  stub = await startStub();
  gateway = await startGateway({
    env: { AUTH_URL: stub.url, REDIS_URL: 'redis://127.0.0.1:1', RATE_LIMIT_IP_MAX: 1 },
  });
});
afterAll(async () => {
  await gateway?.close();
  await stub?.close();
});
beforeEach(() => {
  stub.received.length = 0;
});

/** Log lines are written asynchronously; give the stream a moment. */
async function logLines(match: string, atLeast: number): Promise<number> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const count = gateway.logs.text.split('\n').filter((line) => line.includes(match)).length;
    if (count >= atLeast) return count;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return 0;
}

test('rate limiting fails open: requests are forwarded and a warning is logged', async () => {
  await request(gateway.url).post('/auth/login').send({}).expect(200);
  await request(gateway.url).post('/auth/login').send({}).expect(200);
  expect(stub.received).toHaveLength(2);
  expect(await logLines('"level":40', 2)).toBeGreaterThanOrEqual(2);
  expect(await logLines('rate limit skipped', 2)).toBeGreaterThanOrEqual(2);
});

test('an idempotent POST with a key gets 503 instead of risking a duplicate', async () => {
  const res = await request(gateway.url)
    .post('/auth/register')
    .set('idempotency-key', 'k1')
    .send({})
    .expect(503);
  expect(res.body).toMatchObject({ status: 503 });
  expect(stub.received).toHaveLength(0);
});

test('without a key the same route is forwarded', async () => {
  await request(gateway.url).post('/auth/register').send({}).expect(200);
});
