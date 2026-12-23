'use client';

import { useTranslations } from 'next-intl';
import { startTransition, useActionState, useState } from 'react';
import { weekdayName } from '../lib/format';
import type { Week } from '../lib/hours';
import { saveHoursAction, type HoursState } from '../server/schedule-actions';
import { Intervals } from './intervals';
import { FormError, Saved } from './messages';
import { Button } from './solune';

/** The week is one form, because the API replaces the whole week. */
export function HoursForm({ venueId, initial }: { venueId: string; initial: Week }) {
  const t = useTranslations('hours');
  const [week, setWeek] = useState(initial);
  const [state, save, pending] = useActionState<HoursState, Week>(
    (_previous, next) => saveHoursAction(venueId, next),
    {},
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(() => save(week));
      }}
      className="flex flex-col items-start gap-5"
      noValidate
    >
      {week.map((intervals, index) => {
        const error = state.days?.[index + 1];
        return (
          <Intervals
            key={index}
            legend={weekdayName(index + 1, 'long')}
            intervals={intervals}
            onChange={(next) => setWeek((w) => w.map((day, k) => (k === index ? next : day)))}
            error={error && t(`errors.${error}`)}
          />
        );
      })}
      <FormError error={state.error} />
      <Button type="submit" isPending={pending}>
        {t('save')}
      </Button>
      <Saved when={Boolean(state.saved)} />
    </form>
  );
}
