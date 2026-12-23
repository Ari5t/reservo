'use server';

import { exceptionCreateDto, openingHoursDto } from '@reservo/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { endTime, fromWeek, weekErrors, type DayError, type Week } from '../lib/hours';
import { callGateway } from './gateway';
import { refusal, refused, type FormState } from './refusal';

// Everything here comes from the browser.
const interval = z.object({ start: z.string(), end: z.string() });
const weekInput = z.array(z.array(interval)).length(7);
const exceptionInput = z.object({
  date: z.string(),
  /** Empty for the whole venue. */
  resourceId: z.string(),
  closed: z.boolean(),
  intervals: z.array(interval),
  idempotencyKey: z.string(),
});
export type ExceptionInput = z.infer<typeof exceptionInput>;

export interface HoursState extends FormState {
  days?: Record<number, DayError>;
  saved?: boolean;
}

const schedule = (venueId: string) => ({
  params: { venueId: z.guid().parse(venueId) },
  path: `/venues/${venueId}/schedule`,
});

export async function saveHoursAction(venueId: string, week: Week): Promise<HoursState> {
  const { params, path } = schedule(venueId);
  const hours = fromWeek(weekInput.parse(week));
  const body = openingHoursDto.safeParse({ hours });
  if (!body.success) return { days: weekErrors(body.error.issues, hours) };
  const outcome = await callGateway((api) =>
    api.PUT('/venues/{venueId}/opening-hours', { params: { path: params }, body: body.data }),
  );
  if (outcome.kind !== 'ok') return refusal(outcome, path);
  revalidatePath(path);
  return { saved: true };
}

export async function addExceptionAction(
  venueId: string,
  input: ExceptionInput,
): Promise<FormState> {
  const { params, path } = schedule(venueId);
  const { date, resourceId, closed, intervals, idempotencyKey } = exceptionInput.parse(input);
  const body = exceptionCreateDto.safeParse({
    date,
    ...(resourceId && { resourceId }),
    closed,
    intervals: closed ? [] : intervals.map((i) => ({ start: i.start, end: endTime(i.end) })),
  });
  if (!body.success) return refused(body.error);
  const outcome = await callGateway((api) =>
    api.POST('/venues/{venueId}/exceptions', {
      params: { path: params, header: { 'Idempotency-Key': idempotencyKey } },
      body: body.data,
    }),
  );
  if (outcome.kind === 'conflict') {
    revalidatePath(path);
    return { error: 'exists' };
  }
  if (outcome.kind !== 'ok') return refusal(outcome, path);
  revalidatePath(path);
  return {};
}

export async function removeExceptionAction(
  venueId: string,
  exceptionId: string,
): Promise<FormState> {
  const { params, path } = schedule(venueId);
  const exception = z.guid().parse(exceptionId);
  const outcome = await callGateway((api) =>
    api.DELETE('/venues/{venueId}/exceptions/{exceptionId}', {
      params: { path: { ...params, exceptionId: exception } },
    }),
  );
  if (outcome.kind !== 'ok') return refusal(outcome, path);
  revalidatePath(path);
  return {};
}
