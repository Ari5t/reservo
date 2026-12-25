'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { currencies } from '../lib/money';
import { createVenueAction, updateVenueAction } from '../server/venue-actions';
import { FormError, Saved } from './messages';
import { Button, Select, TextField } from './solune';
import { useForm } from './use-form';

const categories = ['padel', 'tennis'];

interface VenueFormProps {
  /** Present when editing; the time zone and the currency are chosen only at creation. */
  venue?: { id: string; name: string; category: string; city: string };
  timeZones?: string[];
}

export function VenueForm({ venue, timeZones = [] }: VenueFormProps) {
  const t = useTranslations('venueForm');
  const form = useForm(venue ? updateVenueAction.bind(null, venue.id) : createVenueAction);
  const [browserZone, setBrowserZone] = useState('');
  useEffect(() => setBrowserZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  // Runtimes disagree on names such as `Europe/Kyiv`, so the browser's own is added when missing.
  const zones =
    browserZone && !timeZones.includes(browserZone) ? [browserZone, ...timeZones] : timeZones;
  // A category set through the API stays selectable.
  const offered =
    venue && !categories.includes(venue.category) ? [...categories, venue.category] : categories;

  return (
    <form action={form.formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="idempotencyKey" value={form.idempotencyKey} />
      <FormError error={form.error} />
      <TextField
        key={`name-${form.n}`}
        label={t('name')}
        name="name"
        defaultValue={form.value('name', venue?.name)}
        isRequired
        isInvalid={form.invalid('name')}
        errorMessage={t('nameError')}
      />
      <Select
        key={`category-${form.n}`}
        label={t('category')}
        name="category"
        defaultSelectedKey={form.value('category', venue?.category ?? 'padel')}
        options={offered.map((key) => ({
          key,
          label: categories.includes(key) ? t(`categories.${key}`) : key,
        }))}
      />
      <TextField
        key={`city-${form.n}`}
        label={t('city')}
        name="city"
        defaultValue={form.value('city', venue?.city)}
      />
      {!venue && (
        <>
          <Select
            key={`zone-${form.n}-${browserZone}`}
            label={t('timeZone')}
            name="timeZone"
            defaultSelectedKey={form.value('timeZone', browserZone)}
            options={zones.map((zone) => ({ key: zone, label: zone }))}
            isInvalid={form.invalid('timeZone')}
            errorMessage={t('timeZoneError')}
          />
          <Select
            key={`currency-${form.n}`}
            label={t('currency')}
            name="currency"
            defaultSelectedKey={form.value('currency', 'EUR')}
            options={currencies.map((code) => ({ key: code, label: code }))}
          />
          <p className="m-0 text-sm text-muted">{t('fixedLater')}</p>
        </>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" isPending={form.pending}>
          {venue ? t('save') : t('create')}
        </Button>
        {venue && <Saved when={form.saved} />}
      </div>
    </form>
  );
}
