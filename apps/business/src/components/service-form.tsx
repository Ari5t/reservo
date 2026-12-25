'use client';

import { useTranslations } from 'next-intl';
import { addServiceAction, updateServiceAction } from '../server/service-actions';
import { Choices } from './choices';
import { FormError, Saved } from './messages';
import { Button, TextField } from './solune';
import { useForm } from './use-form';

interface ServiceFormProps {
  venueId: string;
  currency: string;
  /** The active courts: an archived one cannot be named. */
  courts: { id: string; name: string }[];
  /** Present when editing; the price is the field's text. */
  service?: {
    id: string;
    name: string;
    durationMinutes: number;
    stepMinutes: number;
    capacity: number;
    price: string;
    resourceIds: string[];
  };
}

export function ServiceForm({ venueId, currency, courts, service }: ServiceFormProps) {
  const t = useTranslations('serviceForm');
  const form = useForm(
    service
      ? updateServiceAction.bind(null, venueId, service.id)
      : addServiceAction.bind(null, venueId),
  );
  const field = (name: string, initial: string, label: string, error: string) => (
    <TextField
      key={`${name}-${form.n}`}
      label={label}
      name={name}
      defaultValue={form.value(name, initial)}
      isRequired
      isInvalid={form.invalid(name)}
      errorMessage={error}
    />
  );
  return (
    <form action={form.formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="idempotencyKey" value={form.idempotencyKey} />
      <FormError error={form.error} />
      {field('name', service?.name ?? '', t('name'), t('nameError'))}
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {field(
          'durationMinutes',
          String(service?.durationMinutes ?? 60),
          t('duration'),
          t('minutesError'),
        )}
        {field('stepMinutes', String(service?.stepMinutes ?? 30), t('step'), t('minutesError'))}
        {field('capacity', String(service?.capacity ?? 4), t('capacity'), t('capacityError'))}
        {field('basePrice', service?.price ?? '', t('price', { currency }), t('priceError'))}
      </div>
      <Choices
        legend={t('courts')}
        name="resourceIds"
        n={form.n}
        options={courts.map((court) => ({ key: court.id, label: court.name }))}
        selected={form.values('resourceIds', service?.resourceIds)}
        error={form.invalid('resourceIds') ? t('courtsError') : undefined}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" isPending={form.pending}>
          {service ? t('save') : t('create')}
        </Button>
        {service && <Saved when={form.saved} />}
      </div>
    </form>
  );
}
