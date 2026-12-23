import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  BookingCreateDto,
  BookingJson,
  BookingListJson,
  BookingListQuery,
  BulkCancelJson,
  Canceller,
  OwnerBookingListQuery,
} from '@reservo/contracts';
import { newEvent, recordEvent } from '@reservo/messaging';
import { and, asc, desc, eq, inArray, lte, sql } from 'drizzle-orm';
import { CatalogClient, slotUnavailable } from '../catalog/catalog-client.js';
import { ProblemException } from '../common/problem.js';
import { EXCLUSION_VIOLATION, pgCode, UNIQUE_VIOLATION } from '../common/pg-errors.js';
import { DB, type Database } from '../db/database.module.js';
import { type BookingRow, bookings } from '../db/schema.js';
import { CLOCK, type Clock } from '../tokens.js';
import { toBookingJson } from './booking-json.js';
import { decodeCursor, decodeStartCursor, encodeCursor, encodeStartCursor } from './cursor.js';
import { requestHash } from './request-hash.js';
import { recordTransition, transition } from './transitions.js';

/** How long an unpaid hold blocks its slot. */
export const HOLD_MINUTES = 10;

/** Rows a bulk cancellation commits at once. */
export const CANCEL_BATCH = 100;

/** Who cancels on behalf of the venue, never the client. */
type VenueCanceller = Exclude<Canceller, 'client'>;

const notStarted = (now: Date) =>
  sql`lower(${bookings.period}) > ${now.toISOString()}::timestamptz`;

@Injectable()
export class BookingsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly catalog: CatalogClient,
  ) {}

  /**
   * Holds a slot. The exclusion constraint is the only thing that decides a race; the
   * Catalog check and the overdue-hold sweep exist for good answers, not for correctness.
   */
  async create(
    userId: string,
    idempotencyKey: string,
    body: BookingCreateDto,
  ): Promise<BookingJson> {
    const hash = requestHash(body);
    // A repeat is answered before asking Catalog: its own hold already makes the slot busy there.
    const earlier = await this.findByKey(userId, idempotencyKey);
    if (earlier) return replay(earlier, hash);

    const startsAt = new Date(body.startsAt);
    const offered = await this.catalog.findSlot(
      body.venueId,
      body.serviceId,
      body.resourceId,
      startsAt,
    );
    const now = this.clock();
    const period = { start: startsAt, end: offered.endsAt };
    const range = `[${period.start.toISOString()},${period.end.toISOString()})`;
    const holdExpiresAt = new Date(now.getTime() + HOLD_MINUTES * 60_000);

    try {
      return await this.db.transaction(async (tx) => {
        // One attempt at a time per resource. Concurrent inserts into an exclusion constraint
        // wait for each other and deadlock (40P01) under load; the constraint still decides.
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${body.resourceId}, 0))`,
        );
        // Holds that ran out but are not swept yet must not block the slot.
        const overdue = await tx
          .update(bookings)
          .set({ status: 'expired', updatedAt: now })
          .where(
            and(
              eq(bookings.resourceId, body.resourceId),
              eq(bookings.status, 'held'),
              lte(bookings.holdExpiresAt, now),
              sql`${bookings.period} && ${range}::tstzrange`,
            ),
          )
          .returning();
        for (const row of overdue) await recordTransition(tx, row, 'expired');

        const [row] = await tx
          .insert(bookings)
          .values({
            userId,
            venueId: body.venueId,
            serviceId: body.serviceId,
            resourceId: body.resourceId,
            period,
            status: 'held',
            holdExpiresAt,
            price: offered.price,
            currency: offered.currency,
            idempotencyKey,
            requestHash: hash,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        await recordEvent(
          tx,
          newEvent('booking.held', 1, {
            bookingId: row!.id,
            venueId: row!.venueId,
            resourceId: row!.resourceId,
            startsAt: period.start.toISOString(),
            endsAt: period.end.toISOString(),
            userId,
            holdExpiresAt: holdExpiresAt.toISOString(),
            price: row!.price,
            currency: row!.currency,
          }),
        );
        return toBookingJson(row!);
      });
    } catch (error) {
      const code = pgCode(error);
      if (code !== EXCLUSION_VIOLATION && code !== UNIQUE_VIOLATION) throw error;
      // A concurrent request with the same key may have won the race: answer as a repeat.
      const winner = await this.findByKey(userId, idempotencyKey);
      if (winner) return replay(winner, hash);
      if (code === EXCLUSION_VIOLATION) throw slotUnavailable();
      throw error;
    }
  }

  /** Cancels the caller's own booking. Repeating it is fine; an expired hold cannot be cancelled. */
  async cancel(userId: string, bookingId: string): Promise<BookingJson> {
    const now = this.clock();
    const cancelled = await this.db.transaction((tx) =>
      transition(
        tx,
        bookingId,
        ['held', 'confirmed'],
        'cancelled',
        now,
        eq(bookings.userId, userId),
        { by: 'client' },
      ),
    );
    if (cancelled) return toBookingJson(cancelled);
    // Not moved: it is already final, or it is not this user's.
    const current = await this.get(userId, bookingId);
    if (current.status === 'expired') throw bookingExpired();
    return current;
  }

  /**
   * Cancels one booking of a venue that has not started, for its owner or staff. The caller
   * has already been checked. Repeating it is fine.
   */
  async cancelForVenue(
    venueId: string,
    bookingId: string,
    by: VenueCanceller,
    reason: string,
  ): Promise<BookingJson> {
    const now = this.clock();
    const ofVenue = eq(bookings.venueId, venueId);
    const cancelled = await this.db.transaction((tx) =>
      transition(
        tx,
        bookingId,
        ['held', 'confirmed'],
        'cancelled',
        now,
        // In the update itself, so a booking cannot start between a check and the write.
        and(ofVenue, notStarted(now)),
        { by, reason },
      ),
    );
    if (cancelled) return toBookingJson(cancelled);
    const [current] = await this.db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, bookingId), ofVenue));
    if (!current) throw new NotFoundException();
    if (current.status === 'expired') throw bookingExpired();
    if (current.status === 'cancelled') return toBookingJson(current);
    throw new ProblemException(409, 'booking-started', 'The booking has already started.');
  }

  /**
   * Cancels every booking of the venue that has not started. Each batch commits on its own, so
   * a run that is cut short keeps what it did and a repeat finishes the rest.
   */
  async cancelAllForVenue(venueId: string, reason: string): Promise<BulkCancelJson> {
    let cancelled = 0;
    for (;;) {
      const count = await this.cancelBatch(venueId, reason);
      cancelled += count;
      if (count < CANCEL_BATCH) return { cancelled };
    }
  }

  private cancelBatch(venueId: string, reason: string): Promise<number> {
    const now = this.clock();
    return this.db.transaction(async (tx) => {
      // The lock settles a race with a client's own cancellation: their row drops out here.
      const due = await tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(
          and(
            eq(bookings.venueId, venueId),
            inArray(bookings.status, ['held', 'confirmed']),
            notStarted(now),
          ),
        )
        .orderBy(asc(bookings.id))
        .limit(CANCEL_BATCH)
        .for('update');
      for (const { id } of due) {
        await transition(tx, id, ['held', 'confirmed'], 'cancelled', now, undefined, {
          by: 'staff',
          reason,
        });
      }
      return due.length;
    });
  }

  /** The caller's bookings in every state, newest first. */
  async list(userId: string, query: BookingListQuery): Promise<BookingListJson> {
    const limit = query.limit ?? 20;
    const after = query.cursor ? decodeCursor(query.cursor) : undefined;
    const rows = await this.db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.userId, userId),
          after &&
            sql`(${bookings.createdAt}, ${bookings.id}) < (${after.createdAt.toISOString()}::timestamptz, ${after.id}::uuid)`,
        ),
      )
      .orderBy(desc(bookings.createdAt), desc(bookings.id))
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map(toBookingJson),
      nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
    };
  }

  /**
   * A venue's bookings, every status, from `query.from` (default: now) by start time. The
   * caller has already been checked.
   */
  async listForVenue(venueId: string, query: OwnerBookingListQuery): Promise<BookingListJson> {
    const limit = query.limit ?? 20;
    const from = query.from ? new Date(query.from) : this.clock();
    const after = query.cursor ? decodeStartCursor(query.cursor) : undefined;
    const start = sql`lower(${bookings.period})`;
    const rows = await this.db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.venueId, venueId),
          sql`${start} >= ${from.toISOString()}::timestamptz`,
          after &&
            sql`(${start}, ${bookings.id}) > (${after.startsAt.toISOString()}::timestamptz, ${after.id}::uuid)`,
        ),
      )
      .orderBy(start, bookings.id)
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map(toBookingJson),
      nextCursor:
        rows.length > limit && last
          ? encodeStartCursor({ startsAt: last.period.start, id: last.id })
          : null,
    };
  }

  /** The caller's booking; 404 for an unknown id and for another user's. */
  async get(userId: string, bookingId: string): Promise<BookingJson> {
    const [row] = await this.db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, bookingId), eq(bookings.userId, userId)));
    if (!row) throw new NotFoundException();
    return toBookingJson(row);
  }

  private async findByKey(userId: string, key: string): Promise<BookingRow | undefined> {
    const [row] = await this.db
      .select()
      .from(bookings)
      .where(and(eq(bookings.userId, userId), eq(bookings.idempotencyKey, key)));
    return row;
  }
}

const bookingExpired = () =>
  new ProblemException(409, 'booking-expired', 'The hold expired; book the slot again.');

function replay(stored: BookingRow, hash: string): BookingJson {
  if (stored.requestHash !== hash) {
    throw new ProblemException(
      422,
      'idempotency-key-reused',
      'This Idempotency-Key was used for a different request.',
    );
  }
  return toBookingJson(stored);
}
