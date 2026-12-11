import { randomUUID } from 'node:crypto';
import { runMigrations } from './migrate.js';
import { startInfra, type Infra } from '../test-support/harness.js';

let infra: Infra;
beforeAll(async () => {
  infra = await startInfra();
});
afterAll(() => infra?.stop());

const insert = (resourceId: string, start: string, end: string, status: string) =>
  infra.admin.query(
    `INSERT INTO bookings (user_id, venue_id, service_id, resource_id, period, status, price, currency,
       idempotency_key, request_hash, created_at, updated_at)
     VALUES ($1, $1, $1, $2, tstzrange($3, $4, '[)'), $5, 100, 'EUR', $6, 'h', now(), now())`,
    [randomUUID(), resourceId, start, end, status, randomUUID()],
  );

test('migrating again is a no-op, and the tables belong to the booking role', async () => {
  await runMigrations(infra.bookingDatabaseUrl);
  const { rows } = await infra.admin.query(
    `SELECT tablename, tableowner FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
  );
  expect(rows.map((r) => r.tablename)).toEqual(['bookings', 'inbox', 'outbox']);
  expect(new Set(rows.map((r) => r.tableowner))).toEqual(new Set(['booking']));
});

test('two overlapping held rows on one resource raise 23P01; touching rows do not', async () => {
  const resource = randomUUID();
  await insert(resource, '2027-01-15T18:00Z', '2027-01-15T19:00Z', 'held');
  await expect(
    insert(resource, '2027-01-15T18:30Z', '2027-01-15T19:30Z', 'held'),
  ).rejects.toMatchObject({ code: '23P01' });
  await insert(resource, '2027-01-15T19:00Z', '2027-01-15T20:00Z', 'confirmed');
});

test('an overlapping cancelled or expired row does not conflict', async () => {
  const resource = randomUUID();
  await insert(resource, '2027-01-15T18:00Z', '2027-01-15T19:00Z', 'held');
  await insert(resource, '2027-01-15T18:30Z', '2027-01-15T19:30Z', 'cancelled');
  await insert(resource, '2027-01-15T18:30Z', '2027-01-15T19:30Z', 'expired');
});

test('an unknown status is rejected by the check constraint', async () => {
  await expect(
    insert(randomUUID(), '2027-02-15T18:00Z', '2027-02-15T19:00Z', 'paid'),
  ).rejects.toMatchObject({ code: '23514' });
});
