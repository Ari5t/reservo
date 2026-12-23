import { inbox } from '@reservo/messaging';
import { pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

export { inbox };

/** Email address per user, from `user.registered`. */
export const users = pgTable('users', {
  userId: uuid('user_id').primaryKey(),
  email: text('email').notNull(),
});

/** Who holds which booking, from `booking.held`: `booking.cancelled` carries no user id. */
export const bookings = pgTable('bookings', {
  bookingId: uuid('booking_id').primaryKey(),
  userId: uuid('user_id').notNull(),
});

/** A venue as Catalog last showed it: a suspended or archived one is no longer public. */
export const venues = pgTable('venues', {
  venueId: uuid('venue_id').primaryKey(),
  name: text('name').notNull(),
  timeZone: text('time_zone').notNull(),
});

/** Every email "sent": the hand-off point for a real sender later. */
export const emails = pgTable(
  'emails',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind', { enum: ['confirmed', 'cancelled'] }).notNull(),
    bookingId: uuid('booking_id').notNull(),
    recipient: text('recipient').notNull(),
    subject: text('subject').notNull(),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('emails_kind_booking_unique').on(t.kind, t.bookingId)],
);
