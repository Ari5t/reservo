import request from 'supertest';
import { seed, SEED_USERS } from './seed.js';
import {
  resetDb,
  startApp,
  startInfra,
  type Infra,
  type RunningApp,
} from './test-support/harness.js';

const env = {
  SEED_CLIENT_PASSWORD: 'seed-client-password',
  SEED_OWNER_PASSWORD: 'seed-owner-password',
  SEED_OPERATOR_PASSWORD: 'seed-operator-password',
  SEED_SUPERADMIN_PASSWORD: 'seed-superadmin-password',
};

let infra: Infra;
let app: RunningApp;

beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra);
  await resetDb(infra);
});
afterAll(async () => {
  await app?.close();
  await infra?.stop();
});

test('seeding twice leaves exactly one user per role, each able to log in', async () => {
  expect(await seed(app.config, env)).toHaveLength(4);
  expect(await seed(app.config, env)).toEqual([]);

  const { rows } = await infra.admin.query('SELECT email, role FROM users ORDER BY role');
  expect(rows).toEqual([
    { email: 'client@reservo.local', role: 'client' },
    { email: 'owner@reservo.local', role: 'owner' },
    { email: 'operator@reservo.local', role: 'operator' },
    { email: 'superadmin@reservo.local', role: 'superadmin' },
  ]);

  for (const user of SEED_USERS) {
    const login = await request(app.url)
      .post('/auth/login')
      .send({ email: user.email, password: env[user.passwordVar] })
      .expect(200);
    const me = await request(app.url)
      .get('/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(me.body.role).toBe(user.role);
  }
});

test('missing seed passwords are named, without values', async () => {
  await expect(seed(app.config, { SEED_CLIENT_PASSWORD: 'x'.repeat(12) })).rejects.toThrow(
    /SEED_OWNER_PASSWORD, SEED_OPERATOR_PASSWORD, SEED_SUPERADMIN_PASSWORD/,
  );
});
