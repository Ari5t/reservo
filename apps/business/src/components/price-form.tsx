'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { weekdayName } from '../lib/format';
import { addPriceAction } from '../server/service-actions';
import { AddDialog, DialogActions } from './add-dialog';
import { Choices } from './choices';
import { FormError } from './messages';
import { TextField, toastQueue } from './solune';
import { TimeInput } from './time-input';
import { useForm } from './use-form';

interface Props {
  venueId: string;
  serviceId: string;
  currency: string;
}

function PriceForm({ venueId, serviceId, currency, close }: Props & { close: () => void }) {
  const t = useTranslations('prices');
  const hint = useId();
  const form = useForm(async (data) => {
    const answer = await addPriceAction(venueId, serviceId, data);
    if (!answer.error && !answer.fields) {
      close();
      toastQueue.add({ title: t('added'), tone: 'success' });
    }
    return answer;
  });
  const time = (name: 'start' | 'end', label: string, error: string) => (
    <TimeInput
      key={`${name}-${form.n}`}
      label={label}
      name={name}
      defaultValue={form.value(name)}
      isRequired
      isInvalid={form.invalid(name)}
      errorMessage={error}
      {...(name === 'end' && { 'aria-describedby': hint })}
    />
  );
  return (
    <form action={form.formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="idempotencyKey" value={form.idempotencyKey} />
      <FormError error={form.error} />
      <Choices
        legend={t('days')}
        name="weekdays"
        n={form.n}
        options={[1, 2, 3, 4, 5, 6, 7].map((day) => ({
          key: String(day),
          label: weekdayName(day),
        }))}
        selected={form.values('weekdays')}
        error={form.invalid('weekdays') ? t('daysError') : undefined}
      />
      <div className="flex flex-col gap-1">
        <div className="flex items-start gap-3">
          {time('start', t('start'), t('startError'))}
          {time('end', t('end'), t('endError'))}
        </div>
        <p id={hint} className="m-0 text-sm text-muted">
          {t('midnight')}
        </p>
      </div>
      <TextField
        key={`price-${form.n}`}
        label={t('price', { currency })}
        name="price"
        defaultValue={form.value('price')}
        isRequired
        isInvalid={form.invalid('price')}
        errorMessage={t('priceError')}
      />
      <DialogActions close={close} submit={t('add')} pending={form.pending} />
    </form>
  );
}

export function AddPrice(props: Props) {
  const t = useTranslations('prices');
  return (
    <AddDialog label={t('add')} title={t('newTitle')}>
      {(close) => <PriceForm {...props} close={close} />}
    </AddDialog>
  );
}
