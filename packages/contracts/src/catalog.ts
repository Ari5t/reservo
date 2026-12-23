import { z } from 'zod';

/** Longest availability range, in days, both ends included. */
export const MAX_AVAILABILITY_DAYS = 14;

const isTimeZone = (tz: string) => {
  // Offsets such as `+01:00` are accepted by Intl but are not IANA zone names.
  if (!/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(tz)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};
const currencies = new Set(Intl.supportedValuesOf('currency'));

export const timeZone = z.string().refine(isTimeZone, 'expected an IANA time zone');
export const currency = z.string().refine((c) => currencies.has(c), 'expected an ISO 4217 code');
const name = z.string().trim().min(1).max(120);
const category = z.string().regex(/^[a-z][a-z0-9-]{1,39}$/, 'expected a lowercase slug');
/** Free-form, category-specific details (court surface, indoor, …). */
export const attributes = z.record(z.string().min(1).max(64), z.json());
/** Money in minor currency units (cents, kopiyky). */
const money = z.number().int().min(0).max(100_000_000);
const minutes = z.number().int().min(5).max(1440);
export const weekday = z.number().int().min(1).max(7);
/** Local wall-clock time `HH:MM`; `24:00` is midnight at the end of the day. */
export const timeOfDay = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/, 'expected HH:MM');
const localDate = z.iso.date();

/** Minutes after local midnight for a `HH:MM` value. */
export function toMinutes(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}
/** `HH:MM` for minutes after local midnight (0–1440). */
export function fromMinutes(value: number): string {
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

const timeInterval = z
  .strictObject({ start: timeOfDay, end: timeOfDay })
  .refine((i) => toMinutes(i.start) < toMinutes(i.end), {
    message: 'start must be before end',
    path: ['end'],
  });
export type TimeInterval = z.infer<typeof timeInterval>;

const overlaps = (list: readonly TimeInterval[]) => {
  const sorted = [...list].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
  return sorted.some((i, k) => k > 0 && toMinutes(i.start) < toMinutes(sorted[k - 1]!.end));
};
const intervals = z
  .array(timeInterval)
  .max(12)
  .refine((list) => !overlaps(list), 'intervals must not overlap');

export const venueStatuses = ['pending', 'active', 'rejected', 'suspended'] as const;
export type VenueStatus = (typeof venueStatuses)[number];
/** The `statusReason` written by the system when the venue's owner is blocked. */
export const OWNER_BLOCKED = 'owner_blocked';

const atLeastOneField = (v: object) => Object.keys(v).length > 0;

// ---- Requests ----

export const venueCreateDto = z.strictObject({
  name,
  category,
  timeZone,
  currency,
  attributes: attributes.default({}),
});
export const venueUpdateDto = z
  .strictObject({ name, category, timeZone, currency, attributes })
  .partial()
  .refine(atLeastOneField, 'expected at least one field');

export const resourceCreateDto = z.strictObject({ name, attributes: attributes.default({}) });
export const resourceUpdateDto = z
  .strictObject({ name, attributes })
  .partial()
  .refine(atLeastOneField, 'expected at least one field');

const resourceIds = z
  .array(z.uuid())
  .min(1)
  .max(100)
  .refine((ids) => new Set(ids).size === ids.length, 'resource ids must be unique');
const serviceFields = {
  name,
  durationMinutes: minutes,
  stepMinutes: minutes,
  capacity: z.number().int().min(1).max(1000),
  basePrice: money,
  resourceIds,
};
export const serviceCreateDto = z.strictObject({
  ...serviceFields,
  stepMinutes: minutes.default(30),
});
export const serviceUpdateDto = z
  .strictObject(serviceFields)
  .partial()
  .refine(atLeastOneField, 'expected at least one field');

export const openingHoursDto = z
  .strictObject({
    hours: z.array(z.strictObject({ weekday, start: timeOfDay, end: timeOfDay })).max(7 * 12),
  })
  .superRefine((dto, ctx) => {
    dto.hours.forEach((h, i) => {
      if (toMinutes(h.start) >= toMinutes(h.end)) {
        ctx.addIssue({
          code: 'custom',
          message: 'start must be before end',
          path: ['hours', i, 'end'],
        });
      }
    });
    for (let day = 1; day <= 7; day += 1) {
      if (overlaps(dto.hours.filter((h) => h.weekday === day))) {
        ctx.addIssue({
          code: 'custom',
          message: `intervals overlap on weekday ${day}`,
          path: ['hours'],
        });
      }
    }
  });

export const exceptionCreateDto = z
  .strictObject({
    date: localDate,
    resourceId: z.uuid().optional(),
    closed: z.boolean(),
    intervals: intervals.default([]),
  })
  .refine((e) => e.closed === (e.intervals.length === 0), {
    message: 'a closure has no intervals; special hours need at least one',
    path: ['intervals'],
  });

export const pricingRuleCreateDto = z
  .strictObject({
    weekdays: z
      .array(weekday)
      .min(1)
      .max(7)
      .refine((d) => new Set(d).size === d.length, 'weekdays must be unique'),
    start: timeOfDay,
    end: timeOfDay,
    price: money,
  })
  .refine((r) => toMinutes(r.start) < toMinutes(r.end), {
    message: 'start must be before end',
    path: ['end'],
  });

const DAY_MS = 86_400_000;
export const availabilityQuery = z
  .strictObject({
    serviceId: z.uuid(),
    from: localDate,
    to: localDate,
    resourceId: z.uuid().optional(),
  })
  .superRefine((q, ctx) => {
    const days = (Date.parse(q.to) - Date.parse(q.from)) / DAY_MS + 1;
    if (days < 1)
      ctx.addIssue({ code: 'custom', message: 'to must not be before from', path: ['to'] });
    if (days > MAX_AVAILABILITY_DAYS) {
      ctx.addIssue({
        code: 'custom',
        message: `range is limited to ${MAX_AVAILABILITY_DAYS} days`,
        path: ['to'],
      });
    }
  });

export const venueListQuery = z.strictObject({
  category: category.optional(),
  limit: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(50))
    .optional(),
  cursor: z.string().max(200).optional(),
});

/** Why staff reject or suspend a venue; shown to its owner. */
export const venueReasonDto = z.strictObject({ reason: z.string().trim().min(1).max(500) });
export const adminVenueListQuery = venueListQuery
  .pick({ limit: true, cursor: true })
  .extend({ status: z.enum(venueStatuses).optional() });

export type VenueReasonDto = z.infer<typeof venueReasonDto>;
export type AdminVenueListQuery = z.infer<typeof adminVenueListQuery>;
export type VenueCreateDto = z.infer<typeof venueCreateDto>;
export type VenueUpdateDto = z.infer<typeof venueUpdateDto>;
export type ResourceCreateDto = z.infer<typeof resourceCreateDto>;
export type ResourceUpdateDto = z.infer<typeof resourceUpdateDto>;
export type ServiceCreateDto = z.infer<typeof serviceCreateDto>;
export type ServiceUpdateDto = z.infer<typeof serviceUpdateDto>;
export type OpeningHoursDto = z.infer<typeof openingHoursDto>;
export type ExceptionCreateDto = z.infer<typeof exceptionCreateDto>;
export type PricingRuleCreateDto = z.infer<typeof pricingRuleCreateDto>;
export type AvailabilityQuery = z.infer<typeof availabilityQuery>;
export type VenueListQuery = z.infer<typeof venueListQuery>;

// ---- Responses ----

const timestamp = z.iso.datetime({ offset: true });
const archivedAt = timestamp.nullable();

export const pricingRuleJson = z.strictObject({
  id: z.uuid(),
  weekdays: z.array(weekday),
  start: timeOfDay,
  end: timeOfDay,
  price: z.number().int(),
});
export const resourceJson = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  attributes,
  archivedAt,
});
export const serviceJson = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  durationMinutes: z.number().int(),
  stepMinutes: z.number().int(),
  capacity: z.number().int(),
  basePrice: z.number().int(),
  resourceIds: z.array(z.uuid()),
  pricingRules: z.array(pricingRuleJson),
  archivedAt,
});
export const exceptionJson = z.strictObject({
  id: z.uuid(),
  date: localDate,
  resourceId: z.uuid().nullable(),
  closed: z.boolean(),
  intervals: z.array(z.strictObject({ start: timeOfDay, end: timeOfDay })),
});
export const venueSummaryJson = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  category: z.string(),
  timeZone: z.string(),
  currency: z.string(),
  attributes,
});
/** A venue with everything in it. Public reads list only active items and no owner id. */
export const venueJson = venueSummaryJson.extend({
  revision: z.number().int(),
  status: z.enum(venueStatuses),
  statusReason: z.string().nullable(),
  archivedAt,
  resources: z.array(resourceJson),
  services: z.array(serviceJson),
  openingHours: z.array(z.strictObject({ weekday, start: timeOfDay, end: timeOfDay })),
  exceptions: z.array(exceptionJson),
});
export const venueListJson = z.strictObject({
  items: z.array(venueSummaryJson),
  nextCursor: z.string().nullable(),
});
/** The caller's own venues, archived ones included. */
export const ownerVenueListJson = z.strictObject({ items: z.array(venueJson) });
/** A venue of any status, as staff read it. */
export const adminVenueJson = venueJson.extend({ ownerId: z.uuid() });
export const adminVenueListJson = z.strictObject({
  items: z.array(
    venueSummaryJson.extend({
      ownerId: z.uuid(),
      status: z.enum(venueStatuses),
      statusReason: z.string().nullable(),
      createdAt: timestamp,
    }),
  ),
  nextCursor: z.string().nullable(),
});
export const slotJson = z.strictObject({
  resourceId: z.uuid(),
  start: timestamp,
  end: timestamp,
  price: z.number().int(),
});
export const availabilityJson = z.strictObject({
  venueId: z.uuid(),
  serviceId: z.uuid(),
  timeZone: z.string(),
  currency: z.string(),
  slots: z.array(slotJson),
});

export type PricingRuleJson = z.infer<typeof pricingRuleJson>;
export type ResourceJson = z.infer<typeof resourceJson>;
export type ServiceJson = z.infer<typeof serviceJson>;
export type ExceptionJson = z.infer<typeof exceptionJson>;
export type VenueSummaryJson = z.infer<typeof venueSummaryJson>;
export type VenueJson = z.infer<typeof venueJson>;
export type VenueListJson = z.infer<typeof venueListJson>;
export type OwnerVenueListJson = z.infer<typeof ownerVenueListJson>;
export type AdminVenueJson = z.infer<typeof adminVenueJson>;
export type AdminVenueListJson = z.infer<typeof adminVenueListJson>;
export type SlotJson = z.infer<typeof slotJson>;
export type AvailabilityJson = z.infer<typeof availabilityJson>;
