import { createHash } from 'node:crypto';
import type { BookingCreateDto } from '@reservo/contracts';

/**
 * SHA-256 over the canonical request: the same slot gives the same hash whatever the JSON key
 * order or the offset `startsAt` was written with.
 */
export function requestHash(body: BookingCreateDto): string {
  const instant = new Date(body.startsAt).toISOString();
  return createHash('sha256')
    .update([body.venueId, body.serviceId, body.resourceId, instant].join('|'))
    .digest('hex');
}
