'use server';

import { venueCreateDto, venueUpdateDto } from '@reservo/contracts';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { currencies } from '../lib/money';
import { idempotency, mergeAttributes, text } from './form';
import { callGateway } from './gateway';
import { refusal, refused, type FormState } from './refusal';

export async function createVenueAction(data: FormData): Promise<FormState> {
  const city = text(data, 'city').trim();
  const body = venueCreateDto.extend({ currency: z.enum(currencies) }).safeParse({
    name: text(data, 'name'),
    category: text(data, 'category'),
    timeZone: text(data, 'timeZone'),
    currency: text(data, 'currency'),
    attributes: city ? { city } : {},
  });
  if (!body.success) return refused(body.error);
  const outcome = await callGateway((api) =>
    api.POST('/venues', { body: body.data, params: idempotency(data) }),
  );
  if (outcome.kind !== 'ok') return refusal(outcome, '/venues/new');
  return redirect(`/venues/${outcome.data.id}`);
}

export async function updateVenueAction(venueId: string, data: FormData): Promise<FormState> {
  // Ids come from the browser.
  const params = { path: { venueId: z.guid().parse(venueId) } };
  const path = `/venues/${venueId}`;
  const current = await callGateway((api) => api.GET('/owner/venues/{venueId}', { params }));
  if (current.kind !== 'ok') return refusal(current, path);
  const body = venueUpdateDto.safeParse({
    name: text(data, 'name'),
    category: text(data, 'category'),
    attributes: mergeAttributes(current.data.attributes, { city: text(data, 'city').trim() }),
  });
  if (!body.success) return refused(body.error);
  const outcome = await callGateway((api) =>
    api.PATCH('/venues/{venueId}', { params, body: body.data }),
  );
  if (outcome.kind !== 'ok') return refusal(outcome, path);
  revalidatePath(path);
  return {};
}

async function venueCommand(venueId: string, command: 'resubmit' | 'archive'): Promise<FormState> {
  const params = { path: { venueId: z.guid().parse(venueId) } };
  const path = `/venues/${venueId}`;
  const outcome = await callGateway((api) => api.POST(`/venues/{venueId}/${command}`, { params }));
  if (outcome.kind !== 'ok') return refusal(outcome, path);
  revalidatePath(path, 'layout');
  return {};
}

export async function resubmitVenueAction(venueId: string) {
  return venueCommand(venueId, 'resubmit');
}

export async function archiveVenueAction(venueId: string) {
  return venueCommand(venueId, 'archive');
}
