import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type AdminVenueJson,
  type AdminVenueListJson,
  type AdminVenueListQuery,
  type EmbedOriginsDto,
  type EmbedOriginsJson,
  type ExceptionCreateDto,
  type ExceptionJson,
  type OpeningHoursDto,
  type PricingRuleCreateDto,
  type PricingRuleJson,
  type ResourceCreateDto,
  type ResourceJson,
  type ResourceUpdateDto,
  type ServiceCreateDto,
  type ServiceJson,
  type ServiceUpdateDto,
  toMinutes,
  type VenueCreateDto,
  type VenueJson,
  type VenueListJson,
  type VenueListQuery,
  type VenueStatsJson,
  venueStatuses,
  type VenueUpdateDto,
} from '@reservo/contracts';
import { and, asc, count, eq, inArray, isNull, sql } from 'drizzle-orm';
import { EXCLUSION_VIOLATION, pgCode, UNIQUE_VIOLATION } from '../common/pg-errors.js';
import { DB, type Database, type Tx } from '../db/database.module.js';
import {
  openingHours,
  pricingRuleDays,
  pricingRules,
  resources,
  scheduleExceptions,
  serviceResources,
  services,
  venues,
} from '../db/schema.js';
import { CLOCK, type Clock } from '../tokens.js';
import { type Action, nextStatus } from './transitions.js';
import { VenueChanges, type VenueRow } from './venue-changes.js';
import {
  loadVenue,
  toExceptionJson,
  toPricingRuleJson,
  toResourceJson,
  toServiceJson,
} from './venue-reads.js';

const invalid = (field: string, message: string) =>
  new BadRequestException({
    statusCode: 400,
    message: 'Validation failed',
    errors: [{ field, message }],
  });

/**
 * Keyset cursor over `(created_at, id)`. The timestamp is kept as Postgres text, because
 * a JS `Date` drops the microseconds and the next page would repeat rows.
 */
const encodeCursor = (createdAt: string, id: string) =>
  Buffer.from(`${createdAt}|${id}`).toString('base64url');
function decodeCursor(cursor: string): { createdAt: string; id: string } {
  const [createdAt, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  if (
    !createdAt ||
    !id ||
    !/^[0-9a-f-]{36}$/.test(id) ||
    !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{1,6})?[+-]\d{2}(:\d{2})?$/.test(createdAt)
  ) {
    throw invalid('cursor', 'Invalid cursor');
  }
  return { createdAt, id };
}

/** Oldest first, the order of both venue lists. */
const pageOrder = [asc(venues.createdAt), asc(venues.id)];
const afterCursor = (cursor: string | undefined) => {
  if (!cursor) return undefined;
  const after = decodeCursor(cursor);
  return sql`(${venues.createdAt}, ${venues.id}) > (${after.createdAt}::timestamptz, ${after.id}::uuid)`;
};

const toSummary = (v: VenueRow) => ({
  id: v.id,
  name: v.name,
  category: v.category,
  timeZone: v.timeZone,
  currency: v.currency,
  attributes: v.attributes as VenueListJson['items'][number]['attributes'],
});

@Injectable()
export class VenuesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly changes: VenueChanges,
  ) {}

  // ---- Reads ----

  async publicVenue(venueId: string): Promise<VenueJson> {
    const venue = await loadVenue(this.db, venueId, { public: true, now: this.clock() });
    if (!venue) throw new NotFoundException();
    return venue;
  }

  async embedOrigins(venueId: string): Promise<EmbedOriginsJson> {
    const [venue] = await this.db
      .select({ origins: venues.embedOrigins })
      .from(venues)
      .where(eq(venues.id, venueId));
    if (!venue) throw new NotFoundException();
    return venue;
  }

  async ownerVenue(ownerId: string, venueId: string): Promise<VenueJson> {
    const [own] = await this.db
      .select({ id: venues.id })
      .from(venues)
      .where(and(eq(venues.id, venueId), eq(venues.ownerId, ownerId)));
    const venue = own && (await loadVenue(this.db, venueId, { public: false, now: this.clock() }));
    if (!venue) throw new NotFoundException();
    return venue;
  }

  /** Venues that are not archived, by moderation status. */
  async statusCounts(): Promise<VenueStatsJson> {
    const rows = await this.db
      .select({ status: venues.status, n: count() })
      .from(venues)
      .where(isNull(venues.archivedAt))
      .groupBy(venues.status);
    const counts = Object.fromEntries(venueStatuses.map((status) => [status, 0]));
    for (const { status, n } of rows) counts[status] = n;
    return counts as VenueStatsJson;
  }

  async ownerVenues(ownerId: string): Promise<VenueJson[]> {
    const rows = await this.db
      .select({ id: venues.id })
      .from(venues)
      .where(eq(venues.ownerId, ownerId))
      .orderBy(asc(venues.createdAt), asc(venues.id));
    const now = this.clock();
    const list = await Promise.all(
      rows.map((r) => loadVenue(this.db, r.id, { public: false, now })),
    );
    return list.filter((v): v is VenueJson => v !== null);
  }

  async list(query: VenueListQuery): Promise<VenueListJson> {
    const limit = query.limit ?? 20;
    const rows = await this.db
      .select({ venue: venues, createdAt: sql<string>`${venues.createdAt}::text` })
      .from(venues)
      .where(
        and(
          isNull(venues.archivedAt),
          eq(venues.status, 'active'),
          query.category ? eq(venues.category, query.category) : undefined,
          afterCursor(query.cursor),
        ),
      )
      .orderBy(...pageOrder)
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map(({ venue }) => toSummary(venue)),
      nextCursor: rows.length > limit && last ? encodeCursor(last.createdAt, last.venue.id) : null,
    };
  }

  // ---- Moderation ----

  async adminList(query: AdminVenueListQuery): Promise<AdminVenueListJson> {
    const limit = query.limit ?? 20;
    const rows = await this.db
      .select({ venue: venues, createdAt: sql<string>`${venues.createdAt}::text` })
      .from(venues)
      .where(
        and(
          isNull(venues.archivedAt),
          query.status ? eq(venues.status, query.status) : undefined,
          afterCursor(query.cursor),
        ),
      )
      .orderBy(...pageOrder)
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map(({ venue }) => ({
        ...toSummary(venue),
        ownerId: venue.ownerId,
        status: venue.status,
        statusReason: venue.statusReason,
        createdAt: venue.createdAt.toISOString(),
      })),
      nextCursor: rows.length > limit && last ? encodeCursor(last.createdAt, last.venue.id) : null,
    };
  }

  async adminVenue(venueId: string): Promise<AdminVenueJson> {
    const [row] = await this.db
      .select({ ownerId: venues.ownerId })
      .from(venues)
      .where(and(eq(venues.id, venueId), isNull(venues.archivedAt)));
    const venue = row && (await loadVenue(this.db, venueId, { public: false, now: this.clock() }));
    if (!venue) throw new NotFoundException();
    return { ...venue, ownerId: row.ownerId };
  }

  /** A staff decision; the status is checked under the row lock, so the slower one gets 409. */
  async decide(
    action: Exclude<Action, 'resubmit'>,
    venueId: string,
    reason?: string,
  ): Promise<AdminVenueJson> {
    await this.changes.moderate(venueId, (tx, venue) => this.transition(tx, venue, action, reason));
    return this.adminVenue(venueId);
  }

  async resubmit(ownerId: string, venueId: string): Promise<VenueJson> {
    await this.changes.apply(ownerId, venueId, (tx, venue) =>
      this.transition(tx, venue, 'resubmit'),
    );
    return this.ownerVenue(ownerId, venueId);
  }

  private async transition(tx: Tx, venue: VenueRow, action: Action, reason?: string) {
    const status = nextStatus(action, venue.status);
    if (!status) throw new ConflictException(`Cannot ${action} a ${venue.status} venue`);
    await tx
      .update(venues)
      .set({ status, statusReason: reason ?? null })
      .where(eq(venues.id, venue.id));
  }

  // ---- Venue ----

  async createVenue(ownerId: string, dto: VenueCreateDto): Promise<VenueJson> {
    const venue = await this.changes.create({ ...dto, ownerId });
    return this.ownerVenue(ownerId, venue.id);
  }

  async updateVenue(ownerId: string, venueId: string, dto: VenueUpdateDto): Promise<VenueJson> {
    await this.changes.apply(ownerId, venueId, (tx) =>
      tx.update(venues).set(dto).where(eq(venues.id, venueId)),
    );
    return this.ownerVenue(ownerId, venueId);
  }

  async archiveVenue(ownerId: string, venueId: string): Promise<VenueJson> {
    await this.changes.apply(ownerId, venueId, (tx) =>
      tx
        .update(venues)
        .set({ archivedAt: sql`coalesce(${venues.archivedAt}, now())` })
        .where(eq(venues.id, venueId)),
    );
    return this.ownerVenue(ownerId, venueId);
  }

  async setEmbedOrigins(
    ownerId: string,
    venueId: string,
    dto: EmbedOriginsDto,
  ): Promise<EmbedOriginsJson> {
    await this.changes.apply(ownerId, venueId, (tx) =>
      tx.update(venues).set({ embedOrigins: dto.origins }).where(eq(venues.id, venueId)),
    );
    return dto;
  }

  // ---- Resources ----

  createResource(ownerId: string, venueId: string, dto: ResourceCreateDto): Promise<ResourceJson> {
    return this.changes.apply(ownerId, venueId, async (tx) => {
      const [row] = await tx
        .insert(resources)
        .values({ ...dto, venueId })
        .returning();
      return toResourceJson(row!);
    });
  }

  updateResource(ownerId: string, venueId: string, resourceId: string, dto: ResourceUpdateDto) {
    return this.changeResource(ownerId, venueId, resourceId, dto);
  }

  archiveResource(ownerId: string, venueId: string, resourceId: string) {
    return this.changeResource(ownerId, venueId, resourceId, {
      archivedAt: sql`coalesce(${resources.archivedAt}, now())`,
    });
  }

  private changeResource(
    ownerId: string,
    venueId: string,
    resourceId: string,
    set: Partial<typeof resources.$inferInsert> | Record<string, unknown>,
  ): Promise<ResourceJson> {
    return this.changes.apply(ownerId, venueId, async (tx) => {
      const [row] = await tx
        .update(resources)
        .set(set)
        .where(and(eq(resources.id, resourceId), eq(resources.venueId, venueId)))
        .returning();
      if (!row) throw new NotFoundException();
      return toResourceJson(row);
    });
  }

  // ---- Services ----

  createService(ownerId: string, venueId: string, dto: ServiceCreateDto): Promise<ServiceJson> {
    const { resourceIds, durationMinutes, stepMinutes, ...rest } = dto;
    return this.changes.apply(ownerId, venueId, async (tx) => {
      await this.assertActiveResources(tx, venueId, resourceIds);
      const [row] = await tx
        .insert(services)
        .values({ ...rest, venueId, durationMin: durationMinutes, stepMin: stepMinutes })
        .returning();
      await tx
        .insert(serviceResources)
        .values(resourceIds.map((id) => ({ serviceId: row!.id, resourceId: id })));
      return toServiceJson(row!, resourceIds, []);
    });
  }

  updateService(ownerId: string, venueId: string, serviceId: string, dto: ServiceUpdateDto) {
    const { resourceIds, durationMinutes, stepMinutes, ...rest } = dto;
    return this.changeService(ownerId, venueId, serviceId, async (tx) => {
      if (resourceIds) {
        await this.assertActiveResources(tx, venueId, resourceIds);
        await tx.delete(serviceResources).where(eq(serviceResources.serviceId, serviceId));
        await tx
          .insert(serviceResources)
          .values(resourceIds.map((id) => ({ serviceId, resourceId: id })));
      }
      return {
        ...rest,
        ...(durationMinutes !== undefined && { durationMin: durationMinutes }),
        ...(stepMinutes !== undefined && { stepMin: stepMinutes }),
      };
    });
  }

  archiveService(ownerId: string, venueId: string, serviceId: string) {
    return this.changeService(ownerId, venueId, serviceId, async () => ({
      archivedAt: sql`coalesce(${services.archivedAt}, now())`,
    }));
  }

  private changeService(
    ownerId: string,
    venueId: string,
    serviceId: string,
    prepare: (tx: Tx) => Promise<Record<string, unknown>>,
  ): Promise<ServiceJson> {
    return this.changes.apply(ownerId, venueId, async (tx) => {
      const [existing] = await tx
        .select({ id: services.id })
        .from(services)
        .where(and(eq(services.id, serviceId), eq(services.venueId, venueId)));
      if (!existing) throw new NotFoundException();
      const set = await prepare(tx);
      const [row] = Object.keys(set).length
        ? await tx.update(services).set(set).where(eq(services.id, serviceId)).returning()
        : await tx.select().from(services).where(eq(services.id, serviceId));
      const links = await tx
        .select({ id: serviceResources.resourceId })
        .from(serviceResources)
        .where(eq(serviceResources.serviceId, serviceId));
      const rules = await tx
        .select()
        .from(pricingRules)
        .where(eq(pricingRules.serviceId, serviceId))
        .orderBy(asc(pricingRules.createdAt), asc(pricingRules.id));
      return toServiceJson(
        row!,
        links.map((l) => l.id),
        rules.map(toPricingRuleJson),
      );
    });
  }

  /** A service may only run on active resources of its own venue. */
  private async assertActiveResources(tx: Tx, venueId: string, ids: readonly string[]) {
    const found = await tx
      .select({ id: resources.id })
      .from(resources)
      .where(
        and(
          inArray(resources.id, [...ids]),
          eq(resources.venueId, venueId),
          isNull(resources.archivedAt),
        ),
      );
    if (found.length !== ids.length) {
      throw invalid('resourceIds', 'Every resource must be an active resource of this venue');
    }
  }

  // ---- Schedule ----

  async setOpeningHours(ownerId: string, venueId: string, dto: OpeningHoursDto) {
    await this.changes.apply(ownerId, venueId, async (tx) => {
      await tx.delete(openingHours).where(eq(openingHours.venueId, venueId));
      if (dto.hours.length) {
        await tx.insert(openingHours).values(
          dto.hours.map((h) => ({
            venueId,
            weekday: h.weekday,
            startMin: toMinutes(h.start),
            endMin: toMinutes(h.end),
          })),
        );
      }
    });
    return {
      hours: [...dto.hours].sort(
        (a, b) => a.weekday - b.weekday || toMinutes(a.start) - toMinutes(b.start),
      ),
    };
  }

  async addException(
    ownerId: string,
    venueId: string,
    dto: ExceptionCreateDto,
  ): Promise<ExceptionJson> {
    try {
      return await this.changes.apply(ownerId, venueId, async (tx) => {
        if (dto.resourceId) {
          const [resource] = await tx
            .select({ id: resources.id })
            .from(resources)
            .where(and(eq(resources.id, dto.resourceId), eq(resources.venueId, venueId)));
          if (!resource) throw invalid('resourceId', 'Not a resource of this venue');
        }
        const [row] = await tx
          .insert(scheduleExceptions)
          .values({
            venueId,
            resourceId: dto.resourceId ?? null,
            date: dto.date,
            closed: dto.closed,
            intervals: dto.intervals.map((i) => ({
              start: toMinutes(i.start),
              end: toMinutes(i.end),
            })),
          })
          .returning();
        return toExceptionJson(row!);
      });
    } catch (error) {
      if (pgCode(error) === UNIQUE_VIOLATION) {
        throw new ConflictException('An exception for this date and target already exists');
      }
      throw error;
    }
  }

  async deleteException(ownerId: string, venueId: string, exceptionId: string): Promise<void> {
    await this.changes.apply(ownerId, venueId, async (tx) => {
      const deleted = await tx
        .delete(scheduleExceptions)
        .where(and(eq(scheduleExceptions.id, exceptionId), eq(scheduleExceptions.venueId, venueId)))
        .returning({ id: scheduleExceptions.id });
      if (!deleted.length) throw new NotFoundException();
    });
  }

  // ---- Pricing ----

  async addPricingRule(
    ownerId: string,
    venueId: string,
    serviceId: string,
    dto: PricingRuleCreateDto,
  ): Promise<PricingRuleJson> {
    const start = toMinutes(dto.start);
    const end = toMinutes(dto.end);
    try {
      return await this.changes.apply(ownerId, venueId, async (tx) => {
        await this.assertService(tx, venueId, serviceId);
        const [rule] = await tx
          .insert(pricingRules)
          .values({
            serviceId,
            weekdays: dto.weekdays,
            startMin: start,
            endMin: end,
            price: dto.price,
          })
          .returning();
        // The exclusion constraint on these rows rejects overlapping rules, even under races.
        await tx.insert(pricingRuleDays).values(
          dto.weekdays.map((weekday) => ({
            ruleId: rule!.id,
            serviceId,
            weekday,
            minutes: [start, end] as [number, number],
          })),
        );
        return toPricingRuleJson(rule!);
      });
    } catch (error) {
      if (pgCode(error) === EXCLUSION_VIOLATION) {
        throw new ConflictException('The rule overlaps another rule of this service');
      }
      throw error;
    }
  }

  async deletePricingRule(ownerId: string, venueId: string, serviceId: string, ruleId: string) {
    await this.changes.apply(ownerId, venueId, async (tx) => {
      await this.assertService(tx, venueId, serviceId);
      const deleted = await tx
        .delete(pricingRules)
        .where(and(eq(pricingRules.id, ruleId), eq(pricingRules.serviceId, serviceId)))
        .returning({ id: pricingRules.id });
      if (!deleted.length) throw new NotFoundException();
    });
  }

  private async assertService(tx: Tx, venueId: string, serviceId: string) {
    const [service] = await tx
      .select({ id: services.id })
      .from(services)
      .where(and(eq(services.id, serviceId), eq(services.venueId, venueId)));
    if (!service) throw new NotFoundException();
  }
}
