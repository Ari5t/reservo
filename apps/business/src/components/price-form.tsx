'use client';

import { useTranslations } from 'next-intl';
import { weekdayName } from '../lib/format';
import { addPriceAction } from '../server/service-actions';
import { Choices } from './choices';
import { FormError, Saved } from './messages';
import { Button, TextField } from './solune';
import { useForm } from './use-form';

export function PriceForm({
  venueId,
  serviceId,
  currency,
}: {
  venueId: string;
  serviceId: string;
  currency: string;
}) {
  const t = useTranslations('prices');
  const form = useForm(addPriceAction.bind(null, venueId, serviceId), { clear: true });
  const field = (name: 'start' | 'end' | 'price', label: string, error: string) => (
    <TextField
      key={`${name}-${form.n}`}
      label={label}
      name={name}
      type={name === 'price' ? 'text' : 'time'}
      defaultValue={form.value(name)}
      isRequired
      isInvalid={form.invalid(name)}
      errorMessage={error}
      {...(name === 'end' && { description: t('midnight') })}
    />
  );
  return (
    <form action={form.formAction} className="flex max-w-sm flex-col gap-4" noValidate>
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
      {field('start', t('start'), t('startError'))}
      {field('end', t('end'), t('endError'))}
      {field('price', t('price', { currency }), t('priceError'))}
      <Button type="submit" isPending={form.pending}>
        {t('add')}
      </Button>
      <Saved when={form.saved} />
    </form>
  );
}
