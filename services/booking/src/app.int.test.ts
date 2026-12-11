import request from 'supertest';
import {
  resetDb,
  type Infra,
  type RunningApp,
  startApp,
  startInfra,
} from './test-support/harness.js';

let infra: Infra;
let app: RunningApp;
beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra);
});
afterAll(async () => {
  await app?.close();
  await infra?.stop();
});
beforeEach(() => resetDb(infra));

test('GET /bookings without a token is 401 problem+json', async () => {
  const res = await request(app.url).get('/bookings').expect(401);
  expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
  expect(res.body).toMatchObject({ status: 401, title: 'Unauthorized' });
});
