import { randomUUID } from 'node:crypto';
import { paymentStatsJson, type UserRole } from '@reservo/contracts';
import request from 'supertest';
import {
  type Infra,
  movableClock,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from '../test-support/harness.js';

const clock = movableClock('2027-01-31T12:00:00Z');
let infra: Infra;
let app: RunningApp;

beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra, { clock });
}, 120_000);
afterAll(async () => {
  await app?.close();
  await infra?.stop();
});
beforeEach(() => resetDb(infra));

const insert = (
  status: string,
  amount: number | null,
  currency: string | null = 'EUR',
  daysAgo = 0,
) =>
  infra.admin.query(
    `INSERT INTO payments (booking_id, amount, currency, status, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $5)`,
    [randomUUID(), amount, currency, status, new Date(clock().getTime() - daysAgo * 86_400_000)],
  );

const read = async (role: UserRole = 'moderator', query = '') =>
  request(app.url)
    .get(`/admin/stats${query}`)
    .set('Authorization', `Bearer ${await app.token(randomUUID(), role)}`);

test('paid and refunded per currency, without what was never charged', async () => {
  await insert('succeeded', 5000);
  await insert('refunded', 3000);
  await insert('succeeded', 80000, 'UAH');
  await insert('cancelled', 1000);
  await insert('pending', 1000);
  await insert('failed', 1000);
  // Left by a booking that ended before its `booking.held` arrived.
  await insert('cancelled', null, null);
  await insert('succeeded', 700, 'EUR', 31);
  const res = await read();
  expect(res.status).toBe(200);
  expect(paymentStatsJson.parse(res.body)).toEqual({
    currencies: [
      { currency: 'EUR', paid: 8000, refunded: 3000 },
      { currency: 'UAH', paid: 80000, refunded: 0 },
    ],
  });
  expect((await read('admin', '?days=90')).body.currencies[0].paid).toBe(8700);
});

test('no charged payment gives an empty list', async () => {
  await insert('cancelled', 1000);
  expect((await read('superadmin')).body).toEqual({ currencies: [] });
});

test('an unsupported period is 400', async () => {
  expect((await read('admin', '?days=365')).status).toBe(400);
});

test.each(['owner', 'client', 'operator'] as const)('%s gets 403', async (role) => {
  expect((await read(role)).status).toBe(403);
});

test('no token is 401', async () => {
  await request(app.url).get('/admin/stats').expect(401);
});
