import { fromAbsolute } from '@internationalized/date';
import {
  type ExceptionJson,
  fromMinutes,
  type PricingRuleJson,
  type ResourceJson,
  type ServiceJson,
  type VenueJson,
} from '@reservo/contracts';
import { and, asc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import type { Database, Tx } from '../db/database.module.js';
import {
  openingHours,
  pricingRules,
  resources,
  scheduleExceptions,
  serviceResources,
  services,
  venues,
} from '../db/schema.js';

const iso = (date: Date | null) => (date ? date.toISOString() : null);

export const toResourceJson = (r: typeof resources.$inferSelect): ResourceJson => ({
  id: r.id,
  name: r.name,
  attributes: r.attributes as ResourceJson['attributes'],
  archivedAt: iso(r.archivedAt),
});

export const toPricingRuleJson = (r: typeof pricingRules.$inferSelect): PricingRuleJson => ({
  id: r.id,
  weekdays: r.weekdays,
  start: fromMinutes(r.startMin),
  end: fromMinutes(r.endMin),
  price: r.price,
});

export const toServiceJson = (
  s: typeof services.$inferSelect,
  resourceIds: string[],
  rules: PricingRuleJson[],
): ServiceJson => ({
  id: s.id,
  name: s.name,
  durationMinutes: s.durationMin,
  stepMinutes: s.stepMin,
  capacity: s.capacity,
  basePrice: s.basePrice,
  resourceIds,
  pricingRules: rules,
  archivedAt: iso(s.archivedAt),
});

export const toExceptionJson = (e: typeof scheduleExceptions.$inferSelect): ExceptionJson => ({
  id: e.id,
  date: e.date,
  resourceId: e.resourceId,
  closed: e.closed,
  intervals: e.intervals.map((i) => ({ start: fromMinutes(i.start), end: fromMinutes(i.end) })),
});

/** Today's date in a time zone. */
export const localToday = (now: Date, timeZone: string) =>
  fromAbsolute(now.getTime(), timeZone).toString().slice(0, 10);

/**
 * A venue with everything in it. The public view hides archived items and past exceptions,
 * and returns `null` unless the venue is active and not archived. No view includes the owner id.
 */
export async function loadVenue(
  db: Database | Tx,
  venueId: string,
  view: { public: boolean; now: Date },
): Promise<VenueJson | null> {
  const [venue] = await db.select().from(venues).where(eq(venues.id, venueId));
  // The one check of what is public, for the venue read and availability alike.
  if (!venue || (view.public && (venue.archivedAt || venue.status !== 'active'))) return null;
  const resourceRows = await db
    .select()
    .from(resources)
    .where(
      and(eq(resources.venueId, venueId), view.public ? isNull(resources.archivedAt) : undefined),
    )
    .orderBy(asc(resources.createdAt), asc(resources.id));
  const serviceRows = await db
    .select()
    .from(services)
    .where(
      and(eq(services.venueId, venueId), view.public ? isNull(services.archivedAt) : undefined),
    )
    .orderBy(asc(services.createdAt), asc(services.id));
  const serviceIds = serviceRows.map((s) => s.id);
  const links = serviceIds.length
    ? await db
        .select()
        .from(serviceResources)
        .where(inArray(serviceResources.serviceId, serviceIds))
    : [];
  const rules = serviceIds.length
    ? await db
        .select()
        .from(pricingRules)
        .where(inArray(pricingRules.serviceId, serviceIds))
        .orderBy(asc(pricingRules.createdAt), asc(pricingRules.id))
    : [];
  const hours = await db
    .select()
    .from(openingHours)
    .where(eq(openingHours.venueId, venueId))
    .orderBy(asc(openingHours.weekday), asc(openingHours.startMin));
  const exceptions = await db
    .select()
    .from(scheduleExceptions)
    .where(
      and(
        eq(scheduleExceptions.venueId, venueId),
        view.public
          ? gte(scheduleExceptions.date, localToday(view.now, venue.timeZone))
          : undefined,
      ),
    )
    .orderBy(asc(scheduleExceptions.date), sql`${scheduleExceptions.resourceId} NULLS FIRST`);

  const visibleResources = new Set(resourceRows.map((r) => r.id));
  return {
    id: venue.id,
    name: venue.name,
    category: venue.category,
    timeZone: venue.timeZone,
    currency: venue.currency,
    attributes: venue.attributes as VenueJson['attributes'],
    revision: venue.revision,
    status: venue.status,
    statusReason: venue.statusReason,
    archivedAt: iso(venue.archivedAt),
    resources: resourceRows.map(toResourceJson),
    services: serviceRows.map((s) =>
      toServiceJson(
        s,
        links
          .filter((l) => l.serviceId === s.id && visibleResources.has(l.resourceId))
          .map((l) => l.resourceId),
        rules.filter((r) => r.serviceId === s.id).map(toPricingRuleJson),
      ),
    ),
    openingHours: hours.map((h) => ({
      weekday: h.weekday,
      start: fromMinutes(h.startMin),
      end: fromMinutes(h.endMin),
    })),
    exceptions: exceptions.map(toExceptionJson),
  };
}
