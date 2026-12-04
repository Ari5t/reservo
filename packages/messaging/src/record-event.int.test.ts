import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { outbox } from './outbox-table.js';
import { newEvent, recordEvent } from './record-event.js';
import { startTestDb, type TestDb } from './test-support/postgres.js';

let t: TestDb;

beforeAll(async () => {
  t = await startTestDb(['CREATE TABLE things (id uuid PRIMARY KEY)']);
});
afterAll(() => t.stop());
beforeEach(() => t.pool.query('TRUNCATE outbox, things'));

const registered = () =>
  newEvent('user.registered', 1, {
    userId: randomUUID(),
    email: 'ann@example.com',
    role: 'client',
  });

const count = async (table: string) =>
  Number((await t.pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n);

test('state change and event commit together', async () => {
  const event = registered();
  await t.db.transaction(async (tx) => {
    await tx.execute(sql`INSERT INTO things (id) VALUES (${event.data.userId})`);
    await recordEvent(tx, event);
  });
  expect(await count('things')).toBe(1);
  const rows = await t.db.select().from(outbox);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ id: event.eventId, type: 'user.registered', publishedAt: null });
});

test('a failure after recording rolls back both the state change and the event', async () => {
  await expect(
    t.db.transaction(async (tx) => {
      await tx.execute(sql`INSERT INTO things (id) VALUES (${randomUUID()})`);
      await recordEvent(tx, registered());
      throw new Error('boom');
    }),
  ).rejects.toThrow('boom');
  expect(await count('things')).toBe(0);
  expect(await count('outbox')).toBe(0);
});

test('an invalid event aborts the surrounding transaction', async () => {
  await expect(
    t.db.transaction(async (tx) => {
      await tx.execute(sql`INSERT INTO things (id) VALUES (${randomUUID()})`);
      await recordEvent(tx, { ...registered(), data: { role: 'client' } } as never);
    }),
  ).rejects.toThrow();
  expect(await count('things')).toBe(0);
  expect(await count('outbox')).toBe(0);
});
