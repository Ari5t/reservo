import { venueStatuses } from '@reservo/contracts';
import { inbox, outbox } from '@reservo/messaging';
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { int4range, tstzrange } from './ranges.js';

export { inbox, outbox };

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const archivedAt = () => timestamp('archived_at', { withTimezone: true });
const attributes = () => jsonb('attributes').$type<Record<string, unknown>>().notNull().default({});

export const venues = pgTable(
  'venues',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id').notNull(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    timeZone: text('time_zone').notNull(),
    currency: text('currency').notNull(),
    attributes: attributes(),
    /** Websites that may show the venue's widget (`frame-ancestors`); public through its own read. */
    embedOrigins: text('embed_origins').array().notNull().default([]),
    /** Platform moderation; only `active` venues are public. Archiving is separate. */
    status: text('status', { enum: venueStatuses }).notNull().default('pending'),
    statusReason: text('status_reason'),
    /** Increases by one with every change; carried by `venue.updated`. */
    revision: integer('revision').notNull().default(1),
    archivedAt: archivedAt(),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('venues_owner_idx').on(t.ownerId),
    index('venues_list_idx').on(t.category, t.createdAt, t.id),
  ],
);

export const resources = pgTable(
  'resources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    venueId: uuid('venue_id')
      .notNull()
      .references(() => venues.id),
    name: text('name').notNull(),
    attributes: attributes(),
    archivedAt: archivedAt(),
    createdAt: createdAt(),
  },
  (t) => [index('resources_venue_idx').on(t.venueId)],
);

export const services = pgTable(
  'services',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    venueId: uuid('venue_id')
      .notNull()
      .references(() => venues.id),
    name: text('name').notNull(),
    durationMin: integer('duration_min').notNull(),
    stepMin: integer('step_min').notNull(),
    capacity: integer('capacity').notNull(),
    /** Minor currency units for the full duration. */
    basePrice: integer('base_price').notNull(),
    archivedAt: archivedAt(),
    createdAt: createdAt(),
  },
  (t) => [index('services_venue_idx').on(t.venueId)],
);

export const serviceResources = pgTable(
  'service_resources',
  {
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    resourceId: uuid('resource_id')
      .notNull()
      .references(() => resources.id),
  },
  (t) => [primaryKey({ columns: [t.serviceId, t.resourceId] })],
);

/** Weekly hours; times are minutes after local midnight, `end_min` up to 1440. */
export const openingHours = pgTable(
  'opening_hours',
  {
    venueId: uuid('venue_id')
      .notNull()
      .references(() => venues.id),
    /** ISO weekday: 1 = Monday … 7 = Sunday. */
    weekday: smallint('weekday').notNull(),
    startMin: smallint('start_min').notNull(),
    endMin: smallint('end_min').notNull(),
  },
  (t) => [primaryKey({ columns: [t.venueId, t.weekday, t.startMin] })],
);

export interface MinuteInterval {
  start: number;
  end: number;
}

export const scheduleExceptions = pgTable(
  'schedule_exceptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    venueId: uuid('venue_id')
      .notNull()
      .references(() => venues.id),
    /** Null: the exception applies to the whole venue. */
    resourceId: uuid('resource_id').references(() => resources.id),
    date: date('date', { mode: 'string' }).notNull(),
    closed: boolean('closed').notNull(),
    intervals: jsonb('intervals').$type<MinuteInterval[]>().notNull().default([]),
  },
  (t) => [
    unique('schedule_exceptions_target_date_key')
      .on(t.venueId, t.resourceId, t.date)
      .nullsNotDistinct(),
  ],
);

export const pricingRules = pgTable(
  'pricing_rules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    weekdays: smallint('weekdays').array().notNull(),
    startMin: smallint('start_min').notNull(),
    endMin: smallint('end_min').notNull(),
    /** Minor currency units for the service's full duration. */
    price: integer('price').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('pricing_rules_service_idx').on(t.serviceId)],
);

/**
 * One row per weekday of a pricing rule. The migration adds an exclusion constraint
 * so two rules of one service never overlap on a weekday.
 */
export const pricingRuleDays = pgTable(
  'pricing_rule_days',
  {
    ruleId: uuid('rule_id')
      .notNull()
      .references(() => pricingRules.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id').notNull(),
    weekday: smallint('weekday').notNull(),
    minutes: int4range('minutes').notNull(),
  },
  (t) => [primaryKey({ columns: [t.ruleId, t.weekday] })],
);

export const bookingStatuses = ['held', 'confirmed', 'cancelled', 'expired'] as const;
export type BookingStatus = (typeof bookingStatuses)[number];

/** Catalog's own record of booked time, built from booking events. */
export const busyIntervals = pgTable(
  'busy_intervals',
  {
    bookingId: uuid('booking_id').primaryKey(),
    venueId: uuid('venue_id').notNull(),
    resourceId: uuid('resource_id').notNull(),
    period: tstzrange('period').notNull(),
    status: text('status', { enum: bookingStatuses }).notNull(),
    holdExpiresAt: timestamp('hold_expires_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('busy_intervals_resource_period_idx').using('gist', t.resourceId, t.period)],
);
