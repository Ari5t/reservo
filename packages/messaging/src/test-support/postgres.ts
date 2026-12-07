import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { inboxDdl } from './inbox-ddl.js';
import { outboxDdl } from './outbox-ddl.js';

/** Same image as infra/docker-compose.yml. */
export const POSTGRES_IMAGE = 'pgvector/pgvector:0.8.7-pg16';

export interface TestDb {
  container: StartedPostgreSqlContainer;
  pool: pg.Pool;
  db: NodePgDatabase;
  stop(): Promise<void>;
}

/** Starts Postgres with the outbox and inbox tables created from their Drizzle definitions. */
export async function startTestDb(extraSql: string[] = []): Promise<TestDb> {
  const container = await new PostgreSqlContainer(POSTGRES_IMAGE).start();
  const pool = new pg.Pool({ connectionString: container.getConnectionUri() });
  for (const statement of [...(await outboxDdl()), ...(await inboxDdl()), ...extraSql])
    await pool.query(statement);
  return {
    container,
    pool,
    db: drizzle(pool),
    async stop() {
      await pool.end();
      await container.stop();
    },
  };
}
