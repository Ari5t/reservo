import type { KnownEvent } from '@reservo/contracts';
import { inbox } from '../inbox-table.js';
import type { PgExecutor } from '../record-event.js';
import type { EventHandler, InboxStore } from './ports.js';

/** InboxStore on a Drizzle Postgres database. */
export class DrizzleInboxStore implements InboxStore {
  constructor(private readonly db: PgExecutor) {}

  process(event: KnownEvent, handle: EventHandler): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const inserted = await tx
        .insert(inbox)
        .values({ eventId: event.eventId, type: event.type })
        .onConflictDoNothing()
        .returning({ eventId: inbox.eventId });
      if (inserted.length === 0) return false;
      await handle(tx, event);
      return true;
    });
  }
}
