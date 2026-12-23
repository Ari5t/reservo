'use server';

import { resourceCreateDto, resourceUpdateDto } from '@reservo/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { idempotency, mergeAttributes, text } from './form';
import { callGateway } from './gateway';
import { refusal, refused, type FormState } from './refusal';

const owned = (data: FormData) => ({
  surface: text(data, 'surface').trim(),
  indoor: data.has('indoor'),
});

export async function addCourtAction(venueId: string, data: FormData): Promise<FormState> {
  // Ids come from the browser.
  const params = { path: { venueId: z.guid().parse(venueId) } };
  const path = `/venues/${venueId}/courts`;
  const body = resourceCreateDto.safeParse({
    name: text(data, 'name'),
    attributes: mergeAttributes({}, owned(data)),
  });
  if (!body.success) return refused(body.error);
  const outcome = await callGateway((api) =>
    api.POST('/venues/{venueId}/resources', {
      params: { ...params, ...idempotency(data) },
      body: body.data,
    }),
  );
  if (outcome.kind !== 'ok') return refusal(outcome, path);
  revalidatePath(path);
  return {};
}

export async function updateCourtAction(
  venueId: string,
  courtId: string,
  data: FormData,
): Promise<FormState> {
  const params = {
    path: { venueId: z.guid().parse(venueId), resourceId: z.guid().parse(courtId) },
  };
  const path = `/venues/${venueId}/courts`;
  const venue = await callGateway((api) => api.GET('/owner/venues/{venueId}', { params }));
  if (venue.kind !== 'ok') return refusal(venue, path);
  const court = venue.data.resources.find((r) => r.id === courtId);
  const body = resourceUpdateDto.safeParse({
    name: text(data, 'name'),
    attributes: mergeAttributes(court?.attributes ?? {}, owned(data)),
  });
  if (!body.success) return refused(body.error);
  const outcome = await callGateway((api) =>
    api.PATCH('/venues/{venueId}/resources/{resourceId}', { params, body: body.data }),
  );
  if (outcome.kind !== 'ok') return refusal(outcome, path);
  revalidatePath(path);
  return {};
}

export async function archiveCourtAction(venueId: string, courtId: string): Promise<FormState> {
  const params = {
    path: { venueId: z.guid().parse(venueId), resourceId: z.guid().parse(courtId) },
  };
  const path = `/venues/${venueId}/courts`;
  const outcome = await callGateway((api) =>
    api.POST('/venues/{venueId}/resources/{resourceId}/archive', { params }),
  );
  if (outcome.kind !== 'ok') return refusal(outcome, path);
  revalidatePath(path);
  return {};
}
