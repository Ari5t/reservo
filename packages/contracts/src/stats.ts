import { z } from 'zod';
import { bookingStatuses } from './booking.js';
import { venueStatuses } from './catalog.js';

/** The period of every statistics endpoint: rows created in the last `days` times 24 hours. */
export const statsQuery = z.strictObject({
  days: z.enum(['7', '30', '90']).default('30').transform(Number),
});
export type StatsQuery = z.infer<typeof statsQuery>;

const count = z.number().int().nonnegative();
const counts = <K extends string>(keys: readonly K[]) =>
  z.strictObject(Object.fromEntries(keys.map((key) => [key, count])) as Record<K, typeof count>);

/** Auth's part: client and owner accounts now; `registered` counts those created in the period. */
export const userStatsJson = z.strictObject({
  clients: count,
  owners: count,
  blocked: count,
  registered: count,
});
/** Catalog's part: venues that are not archived, by moderation status, whatever the period. */
export const venueStatsJson = counts(venueStatuses);
/** Booking's part: bookings made in the period, by their status now. */
export const bookingStatsJson = counts(bookingStatuses);
/** Payments' part, in minor units; `paid` includes what was later refunded. */
export const paymentStatsJson = z.strictObject({
  currencies: z.array(z.strictObject({ currency: z.string(), paid: count, refunded: count })),
});
/** The gateway's aggregated answer; a part is null when its service could not give it. */
export const platformStatsJson = z.strictObject({
  users: userStatsJson.nullable(),
  venues: venueStatsJson.nullable(),
  bookings: bookingStatsJson.nullable(),
  payments: paymentStatsJson.nullable(),
});
/** Booking's answer to an owner: every venue of theirs with its bookings made in the period. */
export const ownerStatsJson = z.strictObject({
  venues: z.array(
    z.strictObject({
      id: z.uuid(),
      name: z.string(),
      confirmed: count,
      cancelled: count,
      revenue: z.array(z.strictObject({ currency: z.string(), amount: count })),
    }),
  ),
});

export type UserStatsJson = z.infer<typeof userStatsJson>;
export type VenueStatsJson = z.infer<typeof venueStatsJson>;
export type BookingStatsJson = z.infer<typeof bookingStatsJson>;
export type PaymentStatsJson = z.infer<typeof paymentStatsJson>;
export type PlatformStatsJson = z.infer<typeof platformStatsJson>;
export type OwnerStatsJson = z.infer<typeof ownerStatsJson>;
