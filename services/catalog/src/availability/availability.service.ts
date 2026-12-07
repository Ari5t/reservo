import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  type AvailabilityJson,
  type AvailabilityQuery,
  toMinutes,
  type VenueJson,
} from '@reservo/contracts';
import { and, inArray, sql } from 'drizzle-orm';
import { AvailabilityCache } from '../cache/availability-cache.js';
import { DB, type Database } from '../db/database.module.js';
import { busyIntervals } from '../db/schema.js';
import { CLOCK, type Clock } from '../tokens.js';
import { loadVenue } from '../venues/venue-reads.js';
import { type Calendar, calculateSlots, formatInstant, type ServiceSpec } from './slots.js';

const DAY_MS = 86_400_000;
const minutes = (i: { start: string; end: string }) => ({
  start: toMinutes(i.start),
  end: toMinutes(i.end),
});

function calendarOf(venue: VenueJson): Calendar {
  return {
    timeZone: venue.timeZone,
    openingHours: venue.openingHours.map((h) => ({ weekday: h.weekday, ...minutes(h) })),
    exceptions: venue.exceptions.map((e) => ({
      resourceId: e.resourceId,
      date: e.date,
      closed: e.closed,
      intervals: e.intervals.map(minutes),
    })),
  };
}

@Injectable()
export class AvailabilityService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly cache: AvailabilityCache,
  ) {}

  async availability(venueId: string, query: AvailabilityQuery): Promise<AvailabilityJson> {
    const now = this.clock();
    const request = [query.serviceId, query.from, query.to, query.resourceId ?? ''].join('|');
    const cached = await this.cache.read(venueId, request);
    if (cached.hit) {
      // A cached answer may hold slots that have started since it was written.
      const nowIso = now.getTime();
      return { ...cached.hit, slots: cached.hit.slots.filter((s) => Date.parse(s.start) > nowIso) };
    }

    // Public view: archived venues, services and resources are unknown here.
    const venue = await loadVenue(this.db, venueId, { public: true, now });
    const service = venue?.services.find((s) => s.id === query.serviceId);
    if (!venue || !service) throw new NotFoundException();
    if (query.resourceId && !service.resourceIds.includes(query.resourceId)) {
      throw new NotFoundException();
    }
    const resourceIds = query.resourceId ? [query.resourceId] : service.resourceIds;

    // Padded by a day on each side: any time zone's local dates fit inside.
    const windowStart = new Date(Date.parse(query.from) - DAY_MS).toISOString();
    const windowEnd = new Date(Date.parse(query.to) + 2 * DAY_MS).toISOString();
    const busy =
      resourceIds.length === 0
        ? []
        : await this.db
            .select()
            .from(busyIntervals)
            .where(
              and(
                inArray(busyIntervals.resourceId, resourceIds),
                inArray(busyIntervals.status, ['held', 'confirmed']),
                sql`${busyIntervals.period} && tstzrange(${windowStart}::timestamptz, ${windowEnd}::timestamptz)`,
              ),
            );

    const spec: ServiceSpec = {
      durationMin: service.durationMinutes,
      stepMin: service.stepMinutes,
      basePrice: service.basePrice,
      pricingRules: service.pricingRules.map((r) => ({
        weekdays: r.weekdays,
        price: r.price,
        ...minutes(r),
      })),
    };
    const slots = calculateSlots({
      calendar: calendarOf(venue),
      service: spec,
      resourceIds,
      from: query.from,
      to: query.to,
      busy: busy.map((b) => ({
        resourceId: b.resourceId,
        start: b.period.start,
        end: b.period.end,
        status: b.status,
        holdExpiresAt: b.holdExpiresAt,
      })),
      now,
    });

    const answer: AvailabilityJson = {
      venueId,
      serviceId: service.id,
      timeZone: venue.timeZone,
      currency: venue.currency,
      slots: slots.map((s) => ({
        resourceId: s.resourceId,
        start: formatInstant(s.start, venue.timeZone),
        end: formatInstant(s.end, venue.timeZone),
        price: s.price,
      })),
    };
    await this.cache.write(venueId, cached.version, request, answer);
    return answer;
  }
}
