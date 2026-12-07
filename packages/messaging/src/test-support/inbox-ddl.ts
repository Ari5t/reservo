import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';
import { inbox } from '../inbox-table.js';

/** SQL that drizzle-kit generates for the inbox table. */
export async function inboxDdl(): Promise<string[]> {
  return generateMigration(generateDrizzleJson({}), generateDrizzleJson({ inbox }));
}
