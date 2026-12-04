import request from 'supertest';
import { signToken } from './test-support/keys.js';
import {
  type RunningGateway,
  startGateway,
  startStub,
  type StubUpstream,
} from './test-support/harness.js';

// The only Nest app in this file, so the captured logs are the gateway's (see startGateway).
let stub: StubUpstream;
let gateway: RunningGateway;

const PASSWORD = 'logs-secret-password';
const REFRESH = 'refresh-token-secret-value';

beforeAll(async () => {
  stub = await startStub();
  gateway = await startGateway({ env: { AUTH_URL: stub.url, LOG_LEVEL: 'trace' } });
});
afterAll(async () => {
  await gateway?.close();
  await stub?.close();
});

test('login and /auth/me through the gateway leave no password or token in the logs', async () => {
  const access = await signToken(gateway.privateKey, { role: 'client' });
  stub.handle((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json', 'set-cookie': `s=${REFRESH}` });
    res.end(
      req.url === '/auth/login'
        ? JSON.stringify({
            accessToken: access,
            refreshToken: REFRESH,
            tokenType: 'Bearer',
            expiresIn: 900,
          })
        : JSON.stringify({ id: 'u1', role: 'client' }),
    );
  });

  await request(gateway.url)
    .post('/auth/login')
    .send({ email: 'ann@example.com', password: PASSWORD })
    .expect(200);
  await request(gateway.url)
    .get('/auth/me')
    .set('authorization', `Bearer ${access}`)
    .set('cookie', `session=${REFRESH}`)
    .expect(200);
  await request(gateway.url)
    .post('/auth/refresh')
    .set('idempotency-key', 'k1')
    .send({ refreshToken: REFRESH })
    .expect(200);

  await new Promise((resolve) => setTimeout(resolve, 100)); // async log stream
  const logs = gateway.logs.text;
  expect(logs).toContain('/auth/me'); // request logs were captured
  expect(logs).toContain('[redacted]');
  for (const secret of [PASSWORD, REFRESH, access]) expect(logs).not.toContain(secret);
});
