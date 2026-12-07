import { inboxDdl } from './test-support/inbox-ddl.js';

test('drizzle-kit generates the inbox table keyed by event id', async () => {
  const sql = (await inboxDdl()).join('\n');
  expect(sql).toContain('CREATE TABLE "inbox"');
  expect(sql).toMatch(/"event_id" uuid PRIMARY KEY NOT NULL/);
  expect(sql).toMatch(/"processed_at" timestamp with time zone DEFAULT now\(\) NOT NULL/);
});
