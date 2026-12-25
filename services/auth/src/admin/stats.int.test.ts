import { randomUUID } from 'node:crypto';
import { type UserRole, userStatsJson } from '@reservo/contracts';
import request from 'supertest';
import {
  resetDb,
  startApp,
  startInfra,
  type Infra,
  type RunningApp,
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

const password = 'correct-horse-battery';

/** A registered account given `role`, with its access token. */
async function account(role: UserRole = 'client') {
  const email = `user-${randomUUID().slice(0, 8)}@example.com`;
  const { body } = await request(app.url)
    .post('/auth/register')
    .send({ email, password })
    .expect(201);
  await infra.admin.query('UPDATE users SET role = $1 WHERE id = $2', [role, body.id]);
  const login = await request(app.url).post('/auth/login').send({ email, password }).expect(200);
  return { id: body.id as string, token: login.body.accessToken as string };
}

const stats = (token: string, query = '') =>
  request(app.url).get(`/admin/stats${query}`).set('Authorization', `Bearer ${token}`);

test('a moderator reads the client and owner accounts, without staff', async () => {
  const moderator = await account('moderator');
  const blocked = await account('client');
  const old = await account('client');
  await account('client');
  await account('owner');
  await account('owner');
  await infra.admin.query('UPDATE users SET blocked_at = now() WHERE id = $1', [blocked.id]);
  await infra.admin.query(
    `UPDATE users SET created_at = now() - interval '40 days' WHERE id = $1`,
    [old.id],
  );
  const res = await stats(moderator.token).expect(200);
  expect(userStatsJson.parse(res.body)).toEqual({
    clients: 3,
    owners: 2,
    blocked: 1,
    registered: 4,
  });
  expect((await stats(moderator.token, '?days=90').expect(200)).body.registered).toBe(5);
});

test.each(['superadmin', 'admin'] as const)('a %s reads them too', async (role) => {
  await stats((await account(role)).token).expect(200);
});

test('a deactivated moderator gets 403 despite the unexpired token', async () => {
  const moderator = await account('moderator');
  await infra.admin.query('UPDATE users SET blocked_at = now() WHERE id = $1', [moderator.id]);
  await stats(moderator.token).expect(403);
});

test('an owner gets 403 and no token 401', async () => {
  await stats((await account('owner')).token).expect(403);
  await request(app.url).get('/admin/stats').expect(401);
});

test('an unsupported period is 400 naming days', async () => {
  const res = await stats((await account('admin')).token, '?days=365').expect(400);
  expect(res.body.errors[0].field).toBe('days');
});

test('a moderator is still 403 on every other admin endpoint', async () => {
  const { token } = await account('moderator');
  const id = randomUUID();
  for (const [method, path] of [
    ['post', '/admin/staff'],
    ['get', '/admin/staff'],
    ['post', `/admin/staff/${id}/deactivate`],
    ['get', '/admin/users'],
    ['post', `/admin/users/${id}/block`],
    ['post', `/admin/users/${id}/unblock`],
  ] as const) {
    await request(app.url)[method](path).set('Authorization', `Bearer ${token}`).expect(403);
  }
});
