// Applies the committed SQL migrations in ./drizzle as the service's own database role.
// Runs with Node's type stripping: `pnpm db:migrate`.
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

export const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));

export async function runMigrations(connectionString: string): Promise<void> {
  const pool = new pg.Pool({ connectionString, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder });
  } finally {
    await pool.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.env.NOTIFICATIONS_DATABASE_URL;
  if (!url) {
    console.error('NOTIFICATIONS_DATABASE_URL is not set');
    process.exit(1);
  }
  await runMigrations(url);
  console.log('notifications migrations applied');
}
