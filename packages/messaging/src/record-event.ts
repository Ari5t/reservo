import { randomUUID } from 'node:crypto';
import { parseEvent, type KnownEvent } from '@reservo/contracts';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { outbox } from './outbox-table.js';

/** A Drizzle database or transaction handle for Postgres. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- schema-agnostic on purpose
export type PgExecutor = PgDatabase<PgQueryResultHKT, any, any>;

/** Builds an event envelope with a fresh id and the current time. */
export function newEvent<const T extends KnownEvent['type']>(
  type: T,
  version: Extract<KnownEvent, { type: T }>['version'],
  data: Extract<KnownEvent, { type: T }>['data'],
): Extract<KnownEvent, { type: T }> {
  return {
    eventId: randomUUID(),
    type,
    version,
    occurredAt: new Date().toISOString(),
    data,
  } as Extract<KnownEvent, { type: T }>;
}

/**
 * Validates an event against its contract and writes it to the outbox.
 * Call it with the transaction that writes the state change: both commit or neither does.
 * Throws (and so aborts the caller's transaction) on an invalid event.
 */
export async function recordEvent(tx: PgExecutor, event: KnownEvent): Promise<void> {
  const valid = parseEvent(event);
  await tx.insert(outbox).values({
    id: valid.eventId,
    type: valid.type,
    version: valid.version,
    payload: valid,
    occurredAt: new Date(valid.occurredAt),
  });
}
