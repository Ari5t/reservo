import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { newEvent, recordEvent } from '@reservo/messaging';
import { and, eq, isNull, type SQL, sql } from 'drizzle-orm';
import { AvailabilityCache } from '../cache/availability-cache.js';
import { DB, type Database, type Tx } from '../db/database.module.js';
import { venues } from '../db/schema.js';

export type VenueRow = typeof venues.$inferSelect;

type Change<T> = (tx: Tx, venue: VenueRow) => Promise<T>;

/**
 * The one path for changes to a venue: lock its row (404 if there is none), apply the change,
 * bump the revision and record `venue.updated` in the same transaction, then make the venue's
 * cached availability stale.
 */
@Injectable()
export class VenueChanges {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly cache: AvailabilityCache,
  ) {}

  /** An owner's change to their own venue. */
  apply<T>(ownerId: string, venueId: string, change: Change<T>) {
    return this.run(venueId, eq(venues.ownerId, ownerId), change);
  }

  /** A staff change to any venue that is not archived. */
  moderate<T>(venueId: string, change: Change<T>) {
    return this.run(venueId, isNull(venues.archivedAt), change);
  }

  private async run<T>(venueId: string, condition: SQL, change: Change<T>) {
    const result = await this.db.transaction(async (tx) => {
      const [venue] = await tx
        .select()
        .from(venues)
        .where(and(eq(venues.id, venueId), condition))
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
