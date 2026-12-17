import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import type { NotificationsConfig } from '../config.js';
import { CONFIG } from '../tokens.js';
import * as schema from './schema.js';

export const POOL = Symbol('POOL');
export const DB = Symbol('DB');
export type Database = NodePgDatabase<typeof schema>;
/** A Drizzle transaction handle for this schema. */
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

@Global()
@Module({
  providers: [
    {
      provide: POOL,
      inject: [CONFIG],
      useFactory: (config: NotificationsConfig) =>
        new pg.Pool({ connectionString: config.NOTIFICATIONS_DATABASE_URL, max: 5 }),
    },
    {
      provide: DB,
      inject: [POOL],
      useFactory: (pool: pg.Pool): Database => drizzle(pool, { schema }),
    },
  ],
  exports: [POOL, DB],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(POOL) private readonly pool: pg.Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
