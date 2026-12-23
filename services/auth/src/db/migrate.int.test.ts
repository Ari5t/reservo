import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { startInfra, type Infra } from '../test-support/harness.js';
import { migrationsFolder, runMigrations } from './migrate.js';

let infra: Infra;
beforeAll(async () => {
  infra = await startInfra();
});
afterAll(() => infra?.stop());

const insert = (pool: pg.Pool, email: string, role: string) =>
  pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)', [
    email,
    'x',
    role,
  ]);

test('a database with users at 0000 keeps their roles, and takes one superadmin only', async () => {
  await infra.admin.query('CREATE DATABASE upgrade OWNER auth');
  const url = infra.authDatabaseUrl.replace(/\/auth$/, '/upgrade');

  // The migrations folder as it was before this change: 0000 only.
  const first = await mkdtemp(join(tmpdir(), 'auth-migrations-'));
  await cp(migrationsFolder, first, { recursive: true });
  const journalFile = join(first, 'meta/_journal.json');
  const journal = JSON.parse(await readFile(journalFile, 'utf8')) as { entries: unknown[] };
  await writeFile(
    journalFile,
    JSON.stringify({ ...journal, entries: journal.entries.slice(0, 1) }),
  );

  const pool = new pg.Pool({ connectionString: url });
  try {
    await migrate(drizzle(pool), { migrationsFolder: first });
    for (const role of ['client', 'owner', 'operator']) {
      await insert(pool, `${role}@example.com`, role);
    }

    await runMigrations(url);

    const { rows } = await pool.query('SELECT email, role FROM users ORDER BY role');
    expect(rows.map((row: { role: string }) => row.role)).toEqual(['client', 'owner', 'operator']);
    await insert(pool, 'root@example.com', 'superadmin');
    await insert(pool, 'a@example.com', 'admin');
    await insert(pool, 'b@example.com', 'admin');
    await expect(insert(pool, 'root2@example.com', 'superadmin')).rejects.toMatchObject({
      code: '23505',
      constraint: 'users_one_superadmin_idx',
    });
  } finally {
    await pool.end();
    await rm(first, { recursive: true, force: true });
  }
});
