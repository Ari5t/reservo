'use server';

import { venueReasonDto } from '@reservo/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { VenueDecision } from '../lib/permissions';
import { text } from './form';
import { callGateway } from './gateway';
import { refusal, type Refusal } from './refusal';

export interface DecisionState {
  decision?: VenueDecision;
  error?: Refusal | 'reason';
  /** Echoed back so the dialog keeps what was typed. */
  reason?: string;
}

export async function decideVenueAction(data: FormData): Promise<DecisionState> {
  const venueId = z.guid().parse(text(data, 'venueId'));
  const decision = z
    .enum(['approve', 'reject', 'suspend', 'restore'])
    .parse(text(data, 'decision'));
  const params = { path: { venueId } };

  let call: Parameters<typeof callGateway>[0];
  if (decision === 'approve' || decision === 'restore') {
    call = (api) => api.POST(`/admin/venues/{venueId}/${decision}`, { params });
  } else {
    const reason = text(data, 'reason');
    const body = venueReasonDto.safeParse({ reason });
    if (!body.success) return { decision, error: 'reason', reason };
    call = (api) => api.POST(`/admin/venues/{venueId}/${decision}`, { params, body: body.data });
  }

  const outcome = await callGateway(call);
  const path = `/venues/${venueId}`;
  if (outcome.kind !== 'ok') {
    return { decision, error: refusal(outcome.kind, path), reason: text(data, 'reason') };
  }
  revalidatePath(path);
  return { decision };
}
