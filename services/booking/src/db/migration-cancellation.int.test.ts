import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type Infra, startInfra } from '../test-support/harness.js';
import { migrationsFolder } from './migrate.js';

let infra: Infra;
beforeAll(async () => {
  infra = await startInfra();
}, 120_000);
afterAll(() => infra?.stop());

const apply = async (file: string) => {
  const sql = await readFile(join(migrationsFolder, `${file}.sql`), 'utf8');
  for (const statement of sql.split('--> statement-breakpoint')) await infra.admin.query(statement);
};

test('0003 applies to a database that already has cancelled bookings', async () => {
  await infra.admin.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  for (const file of ['0000_init', '0001_payment_inbox', '0002_venue_start_idx']) await apply(file);
  await infra.admin.query(
    `INSERT INTO bookings (user_id, venue_id, service_id, resource_id, period, status, price,
       currency, idempotency_key, request_hash, created_at, updated_at)
     VALUES ($1, $1, $1, $1, tstzrange(now(), now() + interval '1 hour'), 'cancelled', 1, 'EUR',
       'k', 'h', now(), now())`,
    [randomUUID()],
  );

  await apply('0003_cancellation');

  const { rows } = await infra.admin.query('SELECT cancelled_by, cancel_reason FROM bookings');
  expect(rows).toEqual([{ cancelled_by: null, cancel_reason: null }]);
});
