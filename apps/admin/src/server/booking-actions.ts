'use server';

import { bookingCancelDto } from '@reservo/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { text } from './form';
import { callGateway } from './gateway';
import { refusal, type Refusal } from './refusal';

export interface CancelState {
  error?: Exclude<Refusal, 'already-decided'> | 'gone' | 'reason';
  /** Echoed back so the dialog keeps what was typed. */
  reason?: string;
  /** How many bookings were cancelled. */
  cancelled?: number;
}

/** Cancels one booking of a venue or, without `bookingId`, all of its future ones. */
export async function cancelBookingsAction(
  venueId: string,
  bookingId: string | undefined,
  data: FormData,
): Promise<CancelState> {
  // Ids come from the browser.
  const venue = z.guid().parse(venueId);
  const booking = z.guid().optional().parse(bookingId);
  const reason = text(data, 'reason');
  const body = bookingCancelDto.safeParse({ reason });
  if (!body.success) return { error: 'reason', reason };

  const path = `/venues/${venue}/bookings`;
  const failed = (kind: string): CancelState => {
    const error = refusal(kind, path);
    return { error: error === 'already-decided' ? 'gone' : error, reason };
  };

  if (booking) {
    const outcome = await callGateway((api) =>
      api.POST('/admin/venues/{venueId}/bookings/{bookingId}/cancel', {
        params: { path: { venueId: venue, bookingId: booking } },
        body: body.data,
      }),
    );
    if (outcome.kind !== 'ok') return failed(outcome.kind);
    revalidatePath(path);
    return { cancelled: 1 };
  }
  const outcome = await callGateway((api) =>
    api.POST('/admin/venues/{venueId}/bookings/cancel', {
      params: { path: { venueId: venue } },
      body: body.data,
    }),
  );
  if (outcome.kind !== 'ok') return failed(outcome.kind);
  revalidatePath(path);
  return { cancelled: outcome.data.cancelled };
}
