import { randomUUID } from 'node:crypto';
import { startInfra, type Infra } from '../test-support/harness.js';
import { runMigrations } from './migrate.js';

let infra: Infra;
beforeAll(async () => {
  infra = await startInfra();
});
afterAll(() => infra?.stop());

test('migrating again is a no-op, and the tables belong to the notifications role', async () => {
  await runMigrations(infra.databaseUrl);
  const { rows } = await infra.admin.query(
    `SELECT tablename, tableowner FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
  );
  expect(rows.map((r) => r.tablename)).toEqual(['bookings', 'emails', 'inbox', 'users', 'venues']);
  expect(new Set(rows.map((r) => r.tableowner))).toEqual(new Set(['notifications']));
});

test('a second email of one kind for one booking raises 23505; another kind is fine', async () => {
  const bookingId = randomUUID();
  const insert = (kind: string) =>
    infra.admin.query(
      `INSERT INTO emails (kind, booking_id, recipient, subject, body) VALUES ($1, $2, 'a@b.c', 's', 'b')`,
      [kind, bookingId],
    );
  await insert('confirmed');
  await expect(insert('confirmed')).rejects.toMatchObject({ code: '23505' });
  await insert('cancelled');
});
