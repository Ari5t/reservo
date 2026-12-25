'use server';

import { bookingCancelDto } from '@reservo/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { text } from './form';
import { callGateway } from './gateway';
import { refusal, refused, type FormState } from './refusal';

export async function cancelBookingAction(
  venueId: string,
  bookingId: string,
  data: FormData,
): Promise<FormState> {
  // Ids come from the browser.
  const params = {
    path: { venueId: z.guid().parse(venueId), bookingId: z.guid().parse(bookingId) },
  };
  const path = `/venues/${venueId}/bookings`;
  const body = bookingCancelDto.safeParse({ reason: text(data, 'reason') });
  if (!body.success) return refused(body.error);
  const outcome = await callGateway((api) =>
    api.POST('/owner/venues/{venueId}/bookings/{bookingId}/cancel', { params, body: body.data }),
  );
  if (outcome.kind !== 'ok') return refusal(outcome, path);
  revalidatePath(path);
  return {};
}
