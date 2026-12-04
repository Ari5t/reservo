import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';
import { outbox } from '../outbox-table.js';

/** SQL that drizzle-kit generates for the outbox table: the same SQL a service's migration gets. */
export async function outboxDdl(): Promise<string[]> {
  return generateMigration(generateDrizzleJson({}), generateDrizzleJson({ outbox }));
}
