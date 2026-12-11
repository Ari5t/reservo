import pg from 'pg';
import { pgCode, UNIQUE_VIOLATION } from '../common/pg-errors.js';
import { runMigrations } from './migrate.js';
import { type Infra, resetDb, startInfra } from '../test-support/harness.js';

let infra: Infra;
beforeAll(async () => {
  infra = await startInfra();
});
afterAll(() => infra?.stop());
beforeEach(() => resetDb(infra));

test('migrating twice is a no-op', async () => {
  await runMigrations(infra.paymentsDatabaseUrl);
  const { rows } = await infra.admin.query(
    "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_name IN ('payments','stripe_events','outbox','inbox')",
  );
  expect(rows[0].n).toBe(4);
});

const insert = (pool: pg.Pool, bookingId: string, intentId: string | null = null) =>
  pool.query(
    `INSERT INTO payments (booking_id, status, intent_id, created_at, updated_at)
     VALUES ($1, 'pending', $2, now(), now())`,
    [bookingId, intentId],
  );

test('a second payment for one booking is a unique violation', async () => {
  const bookingId = crypto.randomUUID();
  await insert(infra.admin, bookingId);
  const error = await insert(infra.admin, bookingId).catch((e: unknown) => e);
  expect(pgCode(error)).toBe(UNIQUE_VIOLATION);
});

test('an Intent belongs to one payment', async () => {
  await insert(infra.admin, crypto.randomUUID(), 'pi_1');
  const error = await insert(infra.admin, crypto.randomUUID(), 'pi_1').catch((e: unknown) => e);
  expect(pgCode(error)).toBe(UNIQUE_VIOLATION);
});

test('an unknown status is rejected', async () => {
  const error = await infra.admin
    .query(
      `INSERT INTO payments (booking_id, status, created_at, updated_at)
       VALUES ($1, 'weird', now(), now())`,
      [crypto.randomUUID()],
    )
    .catch((e: unknown) => e);
  expect(pgCode(error)).toBe('23514');
});
