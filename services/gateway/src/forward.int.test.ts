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
let gateway: RunningGateway;

beforeAll(async () => {
  [redis, stub] = await Promise.all([startRedis(), startStub()]);
  gateway = await startGateway({
    env: {
      AUTH_URL: stub.url,
      BOOKING_URL: stub.url,
      PAYMENTS_URL: stub.url,
      REDIS_URL: redis.url,
      UPSTREAM_TIMEOUT_MS: 500,
    },
  });
});
afterAll(async () => {
  await gateway?.close();
  await Promise.all([stub?.close(), redis?.stop()]);
});
beforeEach(() => {
  stub.received.length = 0;
  stub.handle((req, res) => {
    res.writeHead(201, {
      'content-type': 'application/json',
      'x-internal': 'secret',
      location: '/x',
    });
    res.end(JSON.stringify({ echoed: req.body, url: req.url }));
  });
});

const TRACE = '4bf92f3577b34da6a3ce929d0e0e4736';

describe('forwarding', () => {
  test('method, path, query and body reach the upstream; status and body come back', async () => {
    const res = await request(gateway.url)
      .post('/auth/register?source=web')
      .set('content-type', 'application/json')
      .set('cookie', 'session=abc')
      .send('{"email":"ann@example.com"}')
      .expect(201);
    expect(res.body).toEqual({
      echoed: '{"email":"ann@example.com"}',
      url: '/auth/register?source=web',
    });
    expect(res.headers.location).toBe('/x');
    expect(res.headers['x-internal']).toBeUndefined();
    const [received] = stub.received;
    expect(received?.method).toBe('POST');
    expect(received?.headers['content-type']).toBe('application/json');
    expect(received?.headers.cookie).toBeUndefined();
  });

  test('request id and trace context are sent upstream and logged', async () => {
    const res = await request(gateway.url)
      .post('/auth/login')
      .set('x-request-id', 'abc-123')
      .set('traceparent', `00-${TRACE}-00f067aa0ba902b7-01`)
      .send({})
      .expect(201);
    expect(res.headers['x-request-id']).toBe('abc-123');
    const [received] = stub.received;
    expect(received?.headers['x-request-id']).toBe('abc-123');
    expect(received?.headers.traceparent).toMatch(new RegExp(`^00-${TRACE}-[0-9a-f]{16}-01$`));
    expect(received?.headers.traceparent).not.toContain('00f067aa0ba902b7');
    const lines = gateway.logs.lines.map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(
      lines.some(
        (line) => (line.req as { id?: string })?.id === 'abc-123' && line.traceId === TRACE,
      ),
    ).toBe(true);
  });

  test('a generated request id is returned, sent upstream and logged', async () => {
    const res = await request(gateway.url).post('/auth/login').send({}).expect(201);
    const id = res.headers['x-request-id'];
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(stub.received[0]?.headers['x-request-id']).toBe(id);
    expect(stub.received[0]?.headers.traceparent).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    expect(gateway.logs.text).toContain(id);
  });

  test('an unknown route is 404 problem+json and never reaches the upstream', async () => {
    const res = await request(gateway.url).get('/internal/users').expect(404);
    expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(res.body).toMatchObject({ status: 404, requestId: res.headers['x-request-id'] });
    expect(stub.received).toHaveLength(0);
  });

  test('an upstream validation error becomes 400 problem+json keeping field errors', async () => {
    stub.handle((_req, res) => {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          statusCode: 400,
          message: 'Validation failed',
          errors: [{ field: 'password', message: 'Too small' }],
        }),
      );
    });
    const res = await request(gateway.url).post('/auth/register').send({}).expect(400);
    expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(res.body).toMatchObject({
      status: 400,
      detail: 'Validation failed',
      errors: [{ field: 'password', message: 'Too small' }],
      requestId: res.headers['x-request-id'],
    });
  });

  test('an upstream that does not answer in time is 504', async () => {
    stub.handle(() => undefined); // never responds
    const res = await request(gateway.url).post('/auth/login').send({}).expect(504);
    expect(res.body.status).toBe(504);
  });
});

describe('upstream down', () => {
  test('502 problem+json without the upstream address', async () => {
    const down = await startGateway({
      env: { AUTH_URL: 'http://127.0.0.1:1', REDIS_URL: redis.url },
    });
    try {
      const res = await request(down.url).post('/auth/login').send({}).expect(502);
      expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
      expect(JSON.stringify(res.body)).not.toContain('127.0.0.1');
    } finally {
      await down.close();
    }
  });
});

describe('Idempotency-Key reaches the upstream', () => {
  test('Booking receives the key of POST /bookings unchanged', async () => {
    const token = await signToken(gateway.privateKey, { role: 'client' });
    await request(gateway.url)
      .post('/bookings')
      .set('authorization', `Bearer ${token}`)
      .set('idempotency-key', 'k1')
      .send({})
      .expect(201);
    expect(stub.received[0]).toMatchObject({ method: 'POST', url: '/bookings' });
    expect(stub.received[0]?.headers['idempotency-key']).toBe('k1');
  });

  test('a route that is not idempotent drops the header', async () => {
    await request(gateway.url)
      .post('/auth/login')
      .set('idempotency-key', 'k1')
      .send({})
      .expect(201);
    expect(stub.received[0]?.url).toBe('/auth/login');
    expect(stub.received[0]?.headers['idempotency-key']).toBeUndefined();
  });

  test('an invalid key is refused before it reaches the upstream', async () => {
    const token = await signToken(gateway.privateKey, { role: 'client' });
    await request(gateway.url)
      .post('/bookings')
      .set('authorization', `Bearer ${token}`)
      .set('idempotency-key', 'k'.repeat(256))
      .send({})
      .expect(400);
    expect(stub.received).toHaveLength(0);
  });
});

describe('route-specific request headers', () => {
  test('the webhook signature and the exact body bytes reach Payments', async () => {
    const body = '{ "id" :"evt_1",\n  "type":"payment_intent.succeeded" }';
    await request(gateway.url)
      .post('/payments/webhooks/stripe')
      .set('content-type', 'application/json')
      .set('stripe-signature', 't=1,v1=abc')
      .send(body)
      .expect(201);
    const [received] = stub.received;
    expect(received).toMatchObject({ method: 'POST', url: '/payments/webhooks/stripe', body });
    expect(received?.headers['stripe-signature']).toBe('t=1,v1=abc');
  });

  test('on another route the header is dropped', async () => {
    const token = await signToken(gateway.privateKey, { role: 'client' });
    await request(gateway.url)
      .post('/bookings')
      .set('authorization', `Bearer ${token}`)
      .set('idempotency-key', 'k1')
      .set('stripe-signature', 't=1,v1=abc')
      .send({})
      .expect(201);
    expect(stub.received[0]?.url).toBe('/bookings');
    expect(stub.received[0]?.headers['stripe-signature']).toBeUndefined();
  });
});

describe('upstream concurrency cap', () => {
  test('a burst waits in the gateway: at most UPSTREAM_MAX_CONCURRENCY calls are in flight', async () => {
    const capped = await startGateway({
      env: {
        AUTH_URL: stub.url,
        BOOKING_URL: stub.url,
        PAYMENTS_URL: stub.url,
        REDIS_URL: redis.url,
        UPSTREAM_MAX_CONCURRENCY: 2,
      },
    });
    try {
      let inFlight = 0;
      let peak = 0;
      stub.handle((_req, res) => {
        inFlight += 1;
        peak = Math.max(peak, inFlight);
        setTimeout(() => {
          inFlight -= 1;
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end('{}');
        }, 20);
      });
      const responses = await Promise.all(
        Array.from({ length: 12 }, () => request(capped.url).post('/auth/login').send({})),
      );
      expect(responses.map((r) => r.status)).toEqual(Array(12).fill(200));
      expect(peak).toBe(2);
    } finally {
      await capped.close();
    }
  });

  test('a full upstream does not hold back another upstream', async () => {
    const catalog = await startStub();
    const capped = await startGateway({
      env: {
        AUTH_URL: stub.url,
        CATALOG_URL: catalog.url,
        BOOKING_URL: stub.url,
        PAYMENTS_URL: stub.url,
        REDIS_URL: redis.url,
        UPSTREAM_MAX_CONCURRENCY: 1,
      },
    });
    let release = () => {};
    try {
      stub.handle((_req, res) => {
        release = () => {
          release = () => {};
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end('{}');
        };
      });
      const blocked = request(capped.url)
        .post('/auth/login')
        .send({})
        .then((r) => r);
      while (stub.received.length === 0) await new Promise((r) => setTimeout(r, 5));
      const other = await request(capped.url).get('/venues');
      expect(other.status).toBe(200);
      release();
      expect((await blocked).status).toBe(200);
    } finally {
      release();
      await capped.close();
      await catalog.close();
    }
  });
});
