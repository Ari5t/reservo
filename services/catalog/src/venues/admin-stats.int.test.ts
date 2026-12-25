import { randomUUID } from 'node:crypto';
import { type UserRole, venueStatsJson } from '@reservo/contracts';
import request from 'supertest';
import { ownerApi } from '../test-support/api.js';
import {
  type Infra,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from '../test-support/harness.js';

let infra: Infra;
let app: RunningApp;

beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra);
}, 120_000);
afterAll(async () => {
  await app?.close();
  await infra?.stop();
});
beforeEach(() => resetDb(infra));

const stats = async (role: UserRole = 'moderator', query = '') =>
  request(app.url)
    .get(`/admin/stats${query}`)
    .set('Authorization', `Bearer ${await app.token(randomUUID(), role)}`);

test('venues by status, zero included, archived left out, whatever the period', async () => {
  const owner = ownerApi(app);
  for (let i = 0; i < 2; i++) await owner.approve((await owner.venue()).id);
  await owner.venue();
  const archived = await owner.venue();
  await infra.admin.query('UPDATE venues SET archived_at = now() WHERE id = $1', [archived.id]);
  await infra.admin.query(`UPDATE venues SET created_at = now() - interval '400 days'`);
  const res = await stats('moderator', '?days=7');
  expect(res.status).toBe(200);
  expect(venueStatsJson.parse(res.body)).toEqual({
    pending: 1,
    active: 2,
    rejected: 0,
    suspended: 0,
  });
});

test('rejected and suspended venues are counted', async () => {
  const owner = ownerApi(app);
  for (const status of ['rejected', 'suspended', 'suspended']) {
    const { id } = await owner.venue();
    await infra.admin.query('UPDATE venues SET status = $1 WHERE id = $2', [status, id]);
  }
  expect((await stats('admin')).body).toEqual({
    pending: 0,
    active: 0,
    rejected: 1,
    suspended: 2,
  });
});

test('an unsupported period is 400 naming days', async () => {
  const res = await stats('superadmin', '?days=365');
  expect(res.status).toBe(400);
  expect(res.body.errors[0].field).toBe('days');
});

test.each(['owner', 'client', 'operator'] as const)('%s gets 403', async (role) => {
  expect((await stats(role)).status).toBe(403);
});

test('no token is 401', async () => {
  await request(app.url).get('/admin/stats').expect(401);
});
