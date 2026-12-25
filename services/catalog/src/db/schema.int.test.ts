import { randomUUID } from 'node:crypto';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { migrationsFolder, runMigrations } from './migrate.js';
import { startInfra, type Infra } from '../test-support/harness.js';

let infra: Infra;
beforeAll(async () => {
  infra = await startInfra();
});
afterAll(() => infra?.stop());

test('migrating again is a no-op, and the tables belong to the catalog role', async () => {
  await runMigrations(infra.catalogDatabaseUrl);
  const { rows } = await infra.admin.query(
    `SELECT tablename, tableowner FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
  );
  expect(rows.map((r) => r.tablename)).toEqual([
    'busy_intervals',
    'inbox',
    'opening_hours',
    'outbox',
    'pricing_rule_days',
    'pricing_rules',
    'resources',
    'schedule_exceptions',
    'service_resources',
    'services',
    'venues',
  ]);
  expect(new Set(rows.map((r) => r.tableowner))).toEqual(new Set(['catalog']));
});

test('two overlapping pricing windows of one service on one weekday raise 23P01', async () => {
  const db = new pg.Pool({ connectionString: infra.catalogDatabaseUrl });
  try {
    const venue = randomUUID();
    const service = randomUUID();
    await db.query(
      `INSERT INTO venues (id, owner_id, name, category, time_zone, currency)
       VALUES ($1, $2, 'V', 'padel', 'Europe/Lisbon', 'EUR')`,
      [venue, randomUUID()],
    );
    await db.query(
      `INSERT INTO services (id, venue_id, name, duration_min, step_min, capacity, base_price)
       VALUES ($1, $2, 'S', 90, 30, 4, 42000)`,
      [service, venue],
    );
    const rule = async (start: number, end: number, weekday: number) => {
      const id = randomUUID();
      await db.query(
        `INSERT INTO pricing_rules (id, service_id, weekdays, start_min, end_min, price)
         VALUES ($1, $2, ARRAY[$5::smallint], $3, $4, 60000)`,
        [id, service, start, end, weekday],
      );
      await db.query(
        `INSERT INTO pricing_rule_days (rule_id, service_id, weekday, minutes)
         VALUES ($1, $2, $3, int4range($4, $5))`,
        [id, service, weekday, start, end],
      );
    };
    await rule(18 * 60, 22 * 60, 1);
    // Touching windows and other weekdays are fine.
    await rule(22 * 60, 23 * 60, 1);
    await rule(19 * 60, 20 * 60, 2);
    await expect(rule(21 * 60, 23 * 60, 1)).rejects.toMatchObject({ code: '23P01' });
  } finally {
    await db.end();
  }
});

test('venues that predate moderation become active; later ones are pending', async () => {
  // A copy of the migrations that stops at 0000.
  const folder = await mkdtemp(join(tmpdir(), 'catalog-0000-'));
  await cp(migrationsFolder, folder, { recursive: true });
  const journalPath = join(folder, 'meta', '_journal.json');
  const journal = JSON.parse(await readFile(journalPath, 'utf8'));
  await writeFile(
    journalPath,
    JSON.stringify({ ...journal, entries: journal.entries.slice(0, 1) }),
  );

  await infra.admin.query('CREATE DATABASE upgrade');
  const url = new URL(infra.postgres.getConnectionUri());
  url.pathname = '/upgrade';
  const pool = new pg.Pool({ connectionString: url.toString(), max: 1 });
  const insert = () =>
    pool.query(
      `INSERT INTO venues (id, owner_id, name, category, time_zone, currency)
       VALUES ($1, $1, 'Old', 'padel', 'Europe/Lisbon', 'EUR')`,
      [randomUUID()],
    );
  try {
    await migrate(drizzle(pool), { migrationsFolder: folder });
    await insert();
    await runMigrations(url.toString());
    await insert();
    const { rows } = await pool.query(
      'SELECT status, embed_origins FROM venues ORDER BY created_at',
    );
    expect(rows).toEqual([
      { status: 'active', embed_origins: [] },
      { status: 'pending', embed_origins: [] },
    ]);
  } finally {
    await pool.end();
    await rm(folder, { recursive: true, force: true });
  }
});
