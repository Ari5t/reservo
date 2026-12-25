'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { toOrigins } from '../lib/origins';
import { text } from './form';
import { callGateway } from './gateway';
import { refusal, type FormState } from './refusal';

export async function saveWebsitesAction(venueId: string, data: FormData): Promise<FormState> {
  // Ids come from the browser.
  const params = { path: { venueId: z.guid().parse(venueId) } };
  const path = `/venues/${venueId}/widget`;
  const websites = toOrigins(text(data, 'websites'));
  // The form words what is wrong from the text it keeps.
  if (!('origins' in websites)) return { fields: ['websites'] };
  const outcome = await callGateway((api) =>
    api.PUT('/venues/{venueId}/embed', { params, body: websites }),
  );
  if (outcome.kind !== 'ok') return refusal(outcome, path);
  revalidatePath(path);
  return {};
}
