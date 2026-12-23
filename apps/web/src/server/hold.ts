import { bookingCreateDto } from '@reservo/contracts';
import { callGateway } from './gateway';
import type { Booking } from './data';
import type { Outcome } from '@reservo/web-session';

export interface SlotChoice {
  venueId: string;
  serviceId: string;
  resourceId: string;
  startsAt: string;
}

/**
 * One hold at the gateway. Kept out of the `'use server'` files so it is not a public action.
 * A choice the contract rejects is `invalid`, with no gateway call.
 */
export async function holdSlot(choice: SlotChoice, key: string): Promise<Outcome<Booking>> {
  const body = bookingCreateDto.safeParse(choice);
  if (!body.success || key.length < 1 || key.length > 255) return { kind: 'invalid', fields: {} };
  return callGateway((api) =>
    api.POST('/bookings', { body: body.data, params: { header: { 'Idempotency-Key': key } } }),
  );
}
