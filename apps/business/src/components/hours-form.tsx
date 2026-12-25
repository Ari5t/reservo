'use client';

import { useTranslations } from 'next-intl';
import { startTransition, useActionState, useId, useState } from 'react';
import { weekdayName } from '../lib/format';
import type { Week } from '../lib/hours';
import { saveHoursAction, type HoursState } from '../server/schedule-actions';
import { Intervals } from './intervals';
import { FormError, Saved } from './messages';
import { Button } from './solune';

/** The week is one form, because the API replaces the whole week. */
export function HoursForm({ venueId, initial }: { venueId: string; initial: Week }) {
  const t = useTranslations('hours');
  const midnight = useTranslations('intervals');
  const hint = useId();
  const [week, setWeek] = useState(initial);
  const [copied, setCopied] = useState(false);
  const [state, save, pending] = useActionState<HoursState, Week>(
    (_previous, next) => saveHoursAction(venueId, next),
    {},
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setCopied(false);
        startTransition(() => save(week));
      }}
      className="flex flex-col items-start gap-3"
      noValidate
    >
      <p id={hint} className="m-0 -mt-1 text-sm text-muted">
        {midnight('midnight')}
      </p>
      <div className="flex w-full flex-col divide-y divide-border rounded-lg border border-border bg-surface px-4">
        {week.map((intervals, index) => {
          const error = state.days?.[index + 1];
          return (
            <div key={index}>
              <Intervals
                hintId={hint}
                legend={weekdayName(index + 1, 'long')}
                intervals={intervals}
                onChange={(next) => {
                  setCopied(false);
                  setWeek((w) => w.map((day, k) => (k === index ? next : day)));
                }}
                error={error && t(`errors.${error}`)}
              />
            </div>
          );
        })}
      </div>
      <FormError error={state.error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" isPending={pending}>
          {t('save')}
        </Button>
        <Button
          variant="secondary"
          onPress={() => {
            setWeek((w) => w.map(() => (w[0] ?? []).map((interval) => ({ ...interval }))));
            setCopied(true);
          }}
        >
          {t('copy')}
        </Button>
        <Saved when={Boolean(state.saved) && !copied} />
      </div>
      <p role="status" className="m-0 text-sm text-muted">
        {copied ? t('copied') : ''}
      </p>
    </form>
  );
}
