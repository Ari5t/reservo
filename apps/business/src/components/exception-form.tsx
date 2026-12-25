'use client';

import { parseDate } from '@internationalized/date';
import { useTranslations } from 'next-intl';
import { startTransition, useActionState, useId, useState } from 'react';
import type { Interval } from '../lib/hours';
import { addExceptionAction, type ExceptionInput } from '../server/schedule-actions';
import type { FormState } from '../server/refusal';
import { AddDialog, DialogActions } from './add-dialog';
import { Intervals } from './intervals';
import { FormError } from './messages';
import { Checkbox, DatePicker, Select, toastQueue } from './solune';

const blank = () => ({
  date: '',
  target: 'venue',
  closed: false,
  intervals: [{ start: '', end: '' }] as Interval[],
});

interface Props {
  venueId: string;
  courts: { id: string; name: string }[];
}

/** Every field is state, so nothing typed is lost on a refusal. */
function ExceptionForm({ venueId, courts, close }: Props & { close: () => void }) {
  const t = useTranslations('exceptions');
  const midnight = useTranslations('intervals');
  const hint = useId();
  const [fields, setFields] = useState(blank);
  const [idempotencyKey, setKey] = useState('');
  const set = (patch: Partial<ReturnType<typeof blank>>) => setFields((f) => ({ ...f, ...patch }));
  const [state, add, pending] = useActionState<FormState, ExceptionInput>(
    async (_previous, input) => {
      const answer = await addExceptionAction(venueId, input);
      // A new key after every answer: a double submit repeats it, a corrected form does not.
      setKey('');
      if (!answer.error && !answer.fields) {
        close();
        toastQueue.add({ title: t('added'), tone: 'success' });
      }
      return answer;
    },
    {},
  );
  const invalid = (name: string) => state.fields?.some((f) => f.split('.')[0] === name) ?? false;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const key = idempotencyKey || crypto.randomUUID();
        setKey(key);
        const { target, ...rest } = fields;
        startTransition(() =>
          add({ ...rest, resourceId: target === 'venue' ? '' : target, idempotencyKey: key }),
        );
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      <FormError error={state.error} />
      <DatePicker
        label={t('date')}
        value={fields.date ? parseDate(fields.date) : null}
        onChange={(date) => set({ date: date?.toString() ?? '' })}
        isRequired
        isInvalid={invalid('date')}
        errorMessage={t('dateError')}
      />
      <Select
        label={t('target')}
        selectedKey={fields.target}
        onSelectionChange={(key) => set({ target: String(key) })}
        options={[
          { key: 'venue', label: t('wholeVenue') },
          ...courts.map((court) => ({ key: court.id, label: court.name })),
        ]}
      />
      <Checkbox isSelected={fields.closed} onChange={(closed) => set({ closed })}>
        {t('closed')}
      </Checkbox>
      {!fields.closed && (
        <div>
          <Intervals
            hintId={hint}
            legend={t('special')}
            intervals={fields.intervals}
            onChange={(intervals) => set({ intervals })}
            error={invalid('intervals') ? t('intervalsError') : undefined}
          />
          <p id={hint} className="m-0 text-sm text-muted">
            {midnight('midnight')}
          </p>
        </div>
      )}
      <DialogActions close={close} submit={t('add')} pending={pending} />
    </form>
  );
}

export function AddException(props: Props) {
  const t = useTranslations('exceptions');
  return (
    <AddDialog label={t('add')} title={t('newTitle')}>
      {(close) => <ExceptionForm {...props} close={close} />}
    </AddDialog>
  );
}
