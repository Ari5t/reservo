'use server';

import { pricingRuleCreateDto, serviceCreateDto, serviceUpdateDto } from '@reservo/contracts';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { endTime } from '../lib/hours';
import { parseMoney } from '../lib/money';
import { idempotency, text } from './form';
import { callGateway } from './gateway';
import { refusal, refused, type FormState } from './refusal';

/** An empty or wrong entry is NaN, which the contract refuses. */
const whole = (value: string) => Number(value.trim() || NaN);

const serviceOf = (data: FormData) => ({
  name: text(data, 'name'),
  durationMinutes: whole(text(data, 'durationMinutes')),
  stepMinutes: whole(text(data, 'stepMinutes')),
  capacity: whole(text(data, 'capacity')),
  basePrice: parseMoney(text(data, 'basePrice')) ?? NaN,
  resourceIds: data.getAll('resourceIds'),
});

// Ids come from the browser.
const venuePath = (venueId: string) => ({ venueId: z.guid().parse(venueId) });
const servicePath = (venueId: string, serviceId: string) => ({
  ...venuePath(venueId),
  serviceId: z.guid().parse(serviceId),
});

export async function addServiceAction(venueId: string, data: FormData): Promise<FormState> {
  const params = { path: venuePath(venueId), ...idempotency(data) };
  const path = `/venues/${venueId}/services`;
  const body = serviceCreateDto.safeParse(serviceOf(data));
  if (!body.success) return refused(body.error);
  const outcome = await callGateway((api) =>
    api.POST('/venues/{venueId}/services', { params, body: body.data }),
  );
  if (outcome.kind !== 'ok') return refusal(outcome, `${path}/new`);
  revalidatePath(path);
  return redirect(path);
}

export async function updateServiceAction(
  venueId: string,
  serviceId: string,
  data: FormData,
): Promise<FormState> {
  const params = { path: servicePath(venueId, serviceId) };
  const path = `/venues/${venueId}/services/${serviceId}`;
  const body = serviceUpdateDto.safeParse(serviceOf(data));
  if (!body.success) return refused(body.error);
  const outcome = await callGateway((api) =>
    api.PATCH('/venues/{venueId}/services/{serviceId}', { params, body: body.data }),
  );
  if (outcome.kind !== 'ok') return refusal(outcome, path);
  revalidatePath(path);
  return {};
}

export async function archiveServiceAction(venueId: string, serviceId: string): Promise<FormState> {
  const params = { path: servicePath(venueId, serviceId) };
  const path = `/venues/${venueId}/services/${serviceId}`;
  const outcome = await callGateway((api) =>
    api.POST('/venues/{venueId}/services/{serviceId}/archive', { params }),
  );
  if (outcome.kind !== 'ok') return refusal(outcome, path);
  revalidatePath(path);
  return {};
}

export async function addPriceAction(
  venueId: string,
  serviceId: string,
  data: FormData,
): Promise<FormState> {
  const params = { path: servicePath(venueId, serviceId), ...idempotency(data) };
  const path = `/venues/${venueId}/services/${serviceId}`;
  const body = pricingRuleCreateDto.safeParse({
    weekdays: data.getAll('weekdays').map(Number),
    start: text(data, 'start'),
    end: endTime(text(data, 'end')),
    price: parseMoney(text(data, 'price')) ?? NaN,
  });
  if (!body.success) return refused(body.error);
  const outcome = await callGateway((api) =>
    api.POST('/venues/{venueId}/services/{serviceId}/pricing-rules', { params, body: body.data }),
  );
  if (outcome.kind === 'conflict') {
    revalidatePath(path);
    return { error: 'overlap' };
  }
  if (outcome.kind !== 'ok') return refusal(outcome, path);
  revalidatePath(path);
  return {};
}

export async function removePriceAction(
  venueId: string,
  serviceId: string,
  ruleId: string,
): Promise<FormState> {
  const params = {
    path: { ...servicePath(venueId, serviceId), ruleId: z.guid().parse(ruleId) },
  };
  const path = `/venues/${venueId}/services/${serviceId}`;
  const outcome = await callGateway((api) =>
    api.DELETE('/venues/{venueId}/services/{serviceId}/pricing-rules/{ruleId}', { params }),
  );
  if (outcome.kind !== 'ok') return refusal(outcome, path);
  revalidatePath(path);
  return {};
}
