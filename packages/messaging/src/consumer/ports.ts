import type { KnownEvent } from '@reservo/contracts';
import type { PgExecutor } from '../record-event.js';

/** Applies an event's effects inside the inbox transaction. */
export type EventHandler = (tx: PgExecutor, event: KnownEvent) => Promise<void>;

/** Runs a handler exactly once per event id. */
export interface InboxStore {
  /**
   * In one transaction: records the event id in the inbox and, if it was not there yet,
   * runs `handle`. Returns `false` for a duplicate (nothing run). Throws if the transaction fails.
   */
  process(event: KnownEvent, handle: EventHandler): Promise<boolean>;
}

/** What to do with a delivered message. */
export type Decision = 'ack' | 'dead-letter' | 'retry';
