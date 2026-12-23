import {
  exceptionCreateDto,
  openingHoursDto,
  pricingRuleCreateDto,
  publicUser,
  resourceCreateDto,
  serviceCreateDto,
  tokenPair,
  toMinutes,
  venueCreateDto,
} from '@reservo/contracts';
import { newEvent, recordEvent } from '@reservo/messaging';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { z } from 'zod';
import type { Database } from './db/database.module.js';
import * as schema from './db/schema.js';

const {
  openingHours,
  pricingRuleDays,
  pricingRules,
  resources,
  scheduleExceptions,
  serviceResources,
  services,
  venues,
} = schema;

const seedEnv = z.object({
  CATALOG_DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  AUTH_URL: z.url({ protocol: /^https?$/ }),
  SEED_OWNER_PASSWORD: z.string().min(10),
});
export type SeedEnv = z.infer<typeof seedEnv>;

export const SEED_OWNER_EMAIL = 'owner@reservo.local';

type Peak = z.input<typeof pricingRuleCreateDto>;
interface SeedService extends Omit<z.input<typeof serviceCreateDto>, 'resourceIds'> {
  /** Indexes into the venue's courts; all courts when omitted. */
  courts?: number[];
  peaks: Peak[];
}
interface SeedVenue extends z.input<typeof venueCreateDto> {
  /** Fixed, so a rerun is a no-op. */
  id: string;
  courts: z.input<typeof resourceCreateDto>[];
  services: SeedService[];
  hours: z.input<typeof openingHoursDto>['hours'];
  exceptions: z.input<typeof exceptionCreateDto>[];
}

const everyDay = (start: string, end: string, days = [1, 2, 3, 4, 5, 6, 7]) =>
  days.map((weekday) => ({ weekday, start, end }));
const WEEKDAYS = [1, 2, 3, 4, 5];
const WEEKEND = [6, 7];

/** Development venues: padel and tennis in two time zones. Prices are minor units. */
export const SEED_VENUES: SeedVenue[] = [
  {
    id: '0b6c3f0e-5d1a-4c55-9b0e-000000000001',
    name: 'Padel Club Lisboa',
    category: 'padel',
    timeZone: 'Europe/Lisbon',
    currency: 'EUR',
    attributes: { city: 'Lisbon' },
    courts: [1, 2, 3, 4].map((n) => ({
      name: `Court ${n}`,
      attributes: { surface: 'artificial-grass', indoor: n <= 2 },
    })),
    services: [
      {
        name: 'Padel 60',
        durationMinutes: 60,
        stepMinutes: 30,
        capacity: 4,
        basePrice: 2800,
        peaks: [
          { weekdays: WEEKDAYS, start: '18:00', end: '22:00', price: 3600 },
          { weekdays: WEEKEND, start: '09:00', end: '14:00', price: 3400 },
        ],
      },
      {
        name: 'Padel 90',
        durationMinutes: 90,
        stepMinutes: 30,
        capacity: 4,
        basePrice: 4000,
        peaks: [
          { weekdays: WEEKDAYS, start: '18:00', end: '22:00', price: 5200 },
          { weekdays: WEEKEND, start: '09:00', end: '14:00', price: 4800 },
        ],
      },
    ],
    hours: [...everyDay('07:00', '23:00', WEEKDAYS), ...everyDay('08:00', '22:00', WEEKEND)],
    exceptions: [{ date: '2026-12-25', closed: true }],
  },
  {
    id: '0b6c3f0e-5d1a-4c55-9b0e-000000000002',
    name: 'Lisbon Tennis Centre',
    category: 'tennis',
    timeZone: 'Europe/Lisbon',
    currency: 'EUR',
    attributes: { city: 'Lisbon' },
    courts: [
      { name: 'Clay 1', attributes: { surface: 'clay', indoor: false } },
      { name: 'Clay 2', attributes: { surface: 'clay', indoor: false } },
      { name: 'Hard 1', attributes: { surface: 'hard', indoor: false } },
    ],
    services: [
      {
        name: 'Tennis 60',
        durationMinutes: 60,
        stepMinutes: 60,
        capacity: 4,
        basePrice: 2000,
        peaks: [],
      },
    ],
    hours: everyDay('08:00', '21:00'),
    exceptions: [],
  },
  {
    id: '0b6c3f0e-5d1a-4c55-9b0e-000000000003',
    name: 'Kyiv Padel Arena',
    category: 'padel',
    timeZone: 'Europe/Kyiv',
    currency: 'UAH',
    attributes: { city: 'Kyiv' },
    courts: [1, 2, 3].map((n) => ({
      name: `Court ${n}`,
      attributes: { surface: 'artificial-grass', indoor: true },
    })),
    services: [
      {
        name: 'Padel 90',
        durationMinutes: 90,
        stepMinutes: 30,
        capacity: 4,
        basePrice: 120000,
        peaks: [{ weekdays: WEEKDAYS, start: '18:00', end: '23:00', price: 160000 }],
      },
    ],
    hours: everyDay('07:00', '23:00'),
    exceptions: [],
  },
];

/** The seeded owner's id, through Auth's public API: log in, then `GET /auth/me`. */
export async function ownerIdFromAuth(authUrl: string, password: string): Promise<string> {
  const login = await fetch(new URL('/auth/login', authUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: SEED_OWNER_EMAIL, password }),
  });
  if (!login.ok) {
    throw new Error(
      `Auth login as ${SEED_OWNER_EMAIL} failed with ${login.status}; run the auth seed first`,
    );
  }
  const { accessToken } = tokenPair.parse(await login.json());
  const me = await fetch(new URL('/auth/me', authUrl), {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!me.ok) throw new Error(`Auth /auth/me failed with ${me.status}`);
  const user = publicUser.parse(await me.json());
  if (user.role !== 'owner')
    throw new Error(`${SEED_OWNER_EMAIL} has role ${user.role}, expected owner`);
  return user.id;
}

/** Creates each seed venue that does not exist yet, with one `venue.updated`. Returns their names. */
export async function seedVenues(db: Database, ownerId: string): Promise<string[]> {
  const created: string[] = [];
  for (const seed of SEED_VENUES) {
    // Validated like owner input, so seed data can never hold what the API would reject.
    const { id: _id, courts: _c, services: _s, hours: _h, exceptions: _e, ...venueFields } = seed;
    const venueDto = venueCreateDto.parse(venueFields);
    const inserted = await db.transaction(async (tx) => {
      const [venue] = await tx
        .insert(venues)
        .values({ id: seed.id, ownerId, ...venueDto, status: 'active' })
        .onConflictDoNothing()
        .returning({ id: venues.id });
      if (!venue) return false;

      const courtIds: string[] = [];
      for (const court of seed.courts) {
        const [row] = await tx
          .insert(resources)
          .values({ venueId: seed.id, ...resourceCreateDto.parse(court) })
          .returning({ id: resources.id });
        courtIds.push(row!.id);
      }
      for (const { courts, peaks, ...fields } of seed.services) {
        const resourceIds = courts ? courts.map((i) => courtIds[i]!) : courtIds;
        const dto = serviceCreateDto.parse({ ...fields, resourceIds });
        const [service] = await tx
          .insert(services)
          .values({
            venueId: seed.id,
            name: dto.name,
            durationMin: dto.durationMinutes,
            stepMin: dto.stepMinutes,
            capacity: dto.capacity,
            basePrice: dto.basePrice,
          })
          .returning({ id: services.id });
        const serviceId = service!.id;
        await tx
          .insert(serviceResources)
          .values(resourceIds.map((resourceId) => ({ serviceId, resourceId })));
        for (const peak of peaks) {
          const rule = pricingRuleCreateDto.parse(peak);
          const minutes: [number, number] = [toMinutes(rule.start), toMinutes(rule.end)];
          const [row] = await tx
            .insert(pricingRules)
            .values({
              serviceId,
              weekdays: rule.weekdays,
              startMin: minutes[0],
              endMin: minutes[1],
              price: rule.price,
            })
            .returning({ id: pricingRules.id });
          await tx
            .insert(pricingRuleDays)
            .values(
              rule.weekdays.map((weekday) => ({ ruleId: row!.id, serviceId, weekday, minutes })),
            );
        }
      }
      const { hours } = openingHoursDto.parse({ hours: seed.hours });
      await tx.insert(openingHours).values(
        hours.map((h) => ({
          venueId: seed.id,
          weekday: h.weekday,
          startMin: toMinutes(h.start),
          endMin: toMinutes(h.end),
        })),
      );
      for (const exception of seed.exceptions) {
        const e = exceptionCreateDto.parse(exception);
        await tx.insert(scheduleExceptions).values({
          venueId: seed.id,
          resourceId: e.resourceId ?? null,
          date: e.date,
          closed: e.closed,
          intervals: e.intervals.map((i) => ({ start: toMinutes(i.start), end: toMinutes(i.end) })),
        });
      }
      await recordEvent(tx, newEvent('venue.updated', 1, { venueId: seed.id, revision: 1 }));
      return true;
    });
    if (inserted) created.push(seed.name);
  }
  return created;
}

export async function seed(env: NodeJS.ProcessEnv = process.env): Promise<string[]> {
  const parsed = seedEnv.safeParse(env);
  if (!parsed.success) {
    // Names only: values may be secrets.
    throw new Error(
      `invalid or missing environment variables: ${[...new Set(parsed.error.issues.map((i) => String(i.path[0])))].join(', ')}`,
    );
  }
  const ownerId = await ownerIdFromAuth(parsed.data.AUTH_URL, parsed.data.SEED_OWNER_PASSWORD);
  const pool = new pg.Pool({ connectionString: parsed.data.CATALOG_DATABASE_URL, max: 1 });
  try {
    return await seedVenues(drizzle(pool, { schema }), ownerId);
  } finally {
    await pool.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const created = await seed();
    console.log(created.length ? `seeded: ${created.join(', ')}` : 'seed venues already exist');
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
