import { outboxDdl } from './test-support/outbox-ddl.js';

test('drizzle-kit generates the outbox table with its partial index', async () => {
  const sql = (await outboxDdl()).join('\n');
  expect(sql).toContain('CREATE TABLE "outbox"');
  expect(sql).toMatch(/"id" uuid PRIMARY KEY NOT NULL/);
  expect(sql).toMatch(/"seq" bigserial NOT NULL/);
  expect(sql).toMatch(/"payload" jsonb NOT NULL/);
  expect(sql).toMatch(
    /CREATE INDEX "outbox_unpublished_seq_idx" ON "outbox".*"seq".*WHERE.*published_at.*is null/s,
  );
});
