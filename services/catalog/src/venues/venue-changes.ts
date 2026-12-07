import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { newEvent, recordEvent } from '@reservo/messaging';
import { and, eq, sql } from 'drizzle-orm';
import { AvailabilityCache } from '../cache/availability-cache.js';
import { DB, type Database, type Tx } from '../db/database.module.js';
import { venues } from '../db/schema.js';

export type VenueRow = typeof venues.$inferSelect;

/**
 * The one path for owner changes: lock the caller's venue (404 if it is not theirs), apply the
 * change, bump the revision and record `venue.updated` in the same transaction, then make the
 * venue's cached availability stale.
 */
@Injectable()
export class VenueChanges {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly cache: AvailabilityCache,
  ) {}

  async apply<T>(
    ownerId: string,
    venueId: string,
    change: (tx: Tx, venue: VenueRow) => Promise<T>,
  ) {
    const result = await this.db.transaction(async (tx) => {
      const [venue] = await tx
        .select()
        .from(venues)
        .where(and(eq(venues.id, venueId), eq(venues.ownerId, ownerId)))
        .for('update');
      // Someone else's venue is answered like a missing one.
      if (!venue) throw new NotFoundException();
      const value = await change(tx, venue);
      const [{ revision }] = (await tx
        .update(venues)
        .set({ revision: sql`${venues.revision} + 1`, updatedAt: new Date() })
        .where(eq(venues.id, venueId))
        .returning({ revision: venues.revision })) as [{ revision: number }];
      await recordEvent(tx, newEvent('venue.updated', 1, { venueId, revision }));
      return value;
    });
    await this.cache.invalidate(venueId);
    return result;
  }

  /** Creates a venue at revision 1, with its `venue.updated` event. */
  create(values: typeof venues.$inferInsert): Promise<VenueRow> {
    return this.db.transaction(async (tx) => {
      const [venue] = (await tx.insert(venues).values(values).returning()) as [VenueRow];
      await recordEvent(tx, newEvent('venue.updated', 1, { venueId: venue.id, revision: 1 }));
      return venue;
    });
  }
}
