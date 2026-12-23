import type { z } from 'zod';
import {
  bookingCancelledV1,
  bookingConfirmedV1,
  bookingExpiredV1,
  bookingHeldV1,
} from './booking.js';
import { paymentFailedV1, paymentRefundedV1, paymentSucceededV1 } from './payment-events.js';
import { userBlockedV1, userUnblockedV1 } from './user-blocking.js';
import { userRegisteredV1 } from './user-registered.js';
import { venueUpdatedV1 } from './venue-updated.js';

/** Every event schema by `type@version`. Producers and consumers look schemas up here. */
export const events = {
  'user.registered@1': userRegisteredV1,
  'user.blocked@1': userBlockedV1,
  'user.unblocked@1': userUnblockedV1,
  'venue.updated@1': venueUpdatedV1,
  'booking.held@1': bookingHeldV1,
  'booking.confirmed@1': bookingConfirmedV1,
  'booking.cancelled@1': bookingCancelledV1,
  'booking.expired@1': bookingExpiredV1,
  'payment.succeeded@1': paymentSucceededV1,
  'payment.failed@1': paymentFailedV1,
  'payment.refunded@1': paymentRefundedV1,
} as const;

export type EventKey = keyof typeof events;
export type KnownEvent = z.infer<(typeof events)[EventKey]>;

export function eventKey(event: { type: string; version: number }): string {
  return `${event.type}@${event.version}`;
}

/** Validates an event against its registered schema; throws on an unknown type or invalid shape. */
export function parseEvent(event: unknown): KnownEvent {
  const { type, version } = (event ?? {}) as { type?: unknown; version?: unknown };
  const schema = events[`${String(type)}@${String(version)}` as EventKey];
  if (!schema) throw new Error(`unknown event type: ${String(type)}@${String(version)}`);
  return schema.parse(event);
}
