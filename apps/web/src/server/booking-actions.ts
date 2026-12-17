'use server';

import { bookingCreateDto } from '@reservo/contracts';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { loginHref, safeNext } from '../lib/next-path';
import { callGateway } from './gateway';
import { ACCESS_COOKIE } from './session';

export interface HoldState {
  error?: 'slot-taken' | 'forbidden' | 'invalid' | 'unavailable';
}

const text = (data: FormData, name: string) => {
  const value = data.get(name);
  return typeof value === 'string' ? value : '';
};

export async function holdSlotAction(_previous: HoldState, data: FormData): Promise<HoldState> {
  // Back to the same choice after signing in.
  const next = safeNext(text(data, 'next'));
  if (!(await cookies()).has(ACCESS_COOKIE)) redirect(loginHref(next));

  const body = bookingCreateDto.safeParse({
    venueId: text(data, 'venueId'),
    serviceId: text(data, 'serviceId'),
    resourceId: text(data, 'resourceId'),
    startsAt: text(data, 'startsAt'),
  });
  const key = text(data, 'idempotencyKey');
  if (!body.success || key.length < 1 || key.length > 255) return { error: 'invalid' };

  const outcome = await callGateway((api) =>
    api.POST('/bookings', { body: body.data, params: { header: { 'Idempotency-Key': key } } }),
  );
  switch (outcome.kind) {
    case 'ok':
      return redirect(`/bookings/${outcome.data.id}/pay`);
    case 'conflict':
      return { error: 'slot-taken' };
    case 'unauthorized':
      return redirect(loginHref(next));
    case 'forbidden':
      return { error: 'forbidden' };
    case 'unavailable':
      return { error: 'unavailable' };
    default:
      return { error: 'invalid' };
  }
}

export interface CancelState {
  error?: 'cannot-cancel' | 'unavailable';
}

export async function cancelBookingAction(
  _previous: CancelState,
  data: FormData,
): Promise<CancelState> {
  const id = text(data, 'bookingId');
  if (!(await cookies()).has(ACCESS_COOKIE)) redirect(loginHref('/bookings'));

  const outcome = await callGateway((api) =>
    api.POST('/bookings/{id}/cancel', { params: { path: { id } } }),
  );
  switch (outcome.kind) {
    case 'ok':
      revalidatePath('/bookings');
      return {};
    case 'conflict':
      revalidatePath('/bookings');
      return { error: 'cannot-cancel' };
    case 'unauthorized':
      return redirect(loginHref('/bookings'));
    case 'not-found':
      revalidatePath('/bookings');
      return { error: 'cannot-cancel' };
    default:
      return { error: 'unavailable' };
  }
}
