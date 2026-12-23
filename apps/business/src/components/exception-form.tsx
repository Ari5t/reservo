'use client';

import { useTranslations } from 'next-intl';
import { startTransition, useActionState, useState } from 'react';
import type { Interval } from '../lib/hours';
import { addExceptionAction, type ExceptionInput } from '../server/schedule-actions';
import type { FormState } from '../server/refusal';
import { Intervals } from './intervals';
import { FormError, Saved } from './messages';
import { Button, Checkbox, Select, TextField } from './solune';

const blank = () => ({
  date: '',
  target: 'venue',
  closed: false,
  intervals: [{ start: '', end: '' }] as Interval[],
});

/** Every field is state, so nothing typed is lost on a refusal. */
export function ExceptionForm({
  venueId,
  courts,
}: {
  venueId: string;
  courts: { id: string; name: string }[];
}) {
  const t = useTranslations('exceptions');
  const [fields, setFields] = useState(blank);
  const [idempotencyKey, setKey] = useState('');
  const set = (patch: Partial<ReturnType<typeof blank>>) => setFields((f) => ({ ...f, ...patch }));
  const [state, add, pending] = useActionState<FormState & { saved?: boolean }, ExceptionInput>(
    async (_previous, input) => {
      const answer = await addExceptionAction(venueId, input);
      // A new key after every answer: a double submit repeats it, a corrected form does not.
      setKey('');
      if (answer.error || answer.fields) return answer;
      setFields(blank());
      return { saved: true };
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
      className="flex max-w-md flex-col items-start gap-4"
      noValidate
    >
      <FormError error={state.error} />
      <TextField
        label={t('date')}
        type="date"
        value={fields.date}
        onChange={(date) => set({ date })}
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
        <Intervals
          legend={t('special')}
          intervals={fields.intervals}
          onChange={(intervals) => set({ intervals })}
          error={invalid('intervals') ? t('intervalsError') : undefined}
        />
      )}
      <Button type="submit" isPending={pending}>
        {t('add')}
      </Button>
      <Saved when={Boolean(state.saved)} />
    </form>
  );
}
