import { Inject, Injectable } from '@nestjs/common';
import {
  type BookingStatsJson,
  bookingStatuses,
  type OwnerStatsJson,
  type StatsQuery,
} from '@reservo/contracts';
import { and, asc, count, eq, gte, inArray, type SQL, sql } from 'drizzle-orm';
import { DB, type Database } from '../db/database.module.js';
import { bookings } from '../db/schema.js';
import { CLOCK, type Clock } from '../tokens.js';

const countWhere = (filter: SQL) => sql`count(*) filter (where ${filter})`.mapWith(Number);

@Injectable()
export class StatsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Every venue's bookings made in the period, by their status now. */
  async byStatus(query: StatsQuery): Promise<BookingStatsJson> {
    // shortcut: scans the whole table, add an index on created_at when this page gets slow.
    const rows = await this.db
      .select({ status: bookings.status, n: count() })
      .from(bookings)
      .where(this.madeIn(query))
      .groupBy(bookings.status);
    const counts = Object.fromEntries(bookingStatuses.map((status) => [status, 0]));
    for (const { status, n } of rows) counts[status] = n;
    return counts as BookingStatsJson;
  }

  async forVenues(
    venues: readonly { id: string; name: string }[],
    query: StatsQuery,
  ): Promise<OwnerStatsJson> {
    const confirmed = eq(bookings.status, 'confirmed');
    const rows =
      venues.length === 0
        ? []
        : await this.db
            .select({
              venueId: bookings.venueId,
              currency: bookings.currency,
              confirmed: countWhere(confirmed),
              cancelled: countWhere(eq(bookings.status, 'cancelled')),
              // Price of confirmed bookings is the money kept only because every paid
              // cancellation is refunded in full (ADR 0019); partial refunds break this.
              revenue: sql`coalesce(sum(${bookings.price}) filter (where ${confirmed}), 0)`.mapWith(
                Number,
              ),
            })
            .from(bookings)
            .where(
              and(
                inArray(
                  bookings.venueId,
                  venues.map((v) => v.id),
                ),
                this.madeIn(query),
              ),
            )
            .groupBy(bookings.venueId, bookings.currency)
            .orderBy(asc(bookings.currency));
    return {
      venues: venues.map(({ id, name }) => {
        const own = rows.filter((row) => row.venueId === id);
        return {
          id,
          name,
          confirmed: own.reduce((total, row) => total + row.confirmed, 0),
          cancelled: own.reduce((total, row) => total + row.cancelled, 0),
          revenue: own
            .filter((row) => row.confirmed > 0)
            .map((row) => ({ currency: row.currency, amount: row.revenue })),
        };
      }),
    };
  }

  private madeIn({ days }: StatsQuery): SQL {
    return gte(bookings.createdAt, new Date(this.clock().getTime() - days * 86_400_000));
  }
}
