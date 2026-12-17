'use client';

import { parseDate } from '@internationalized/date';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useActionState, useEffect, useTransition } from 'react';
import { withParams } from '../lib/cursors';
import { holdSlotAction, type HoldState } from '../server/booking-actions';
import { Button, Calendar, Select, TimeSlotGrid } from './solune';

interface Option {
  key: string;
  label: string;
}

export interface SlotPickerProps {
  venueId: string;
  services: Option[];
  courts: Option[];
  serviceId: string;
  resourceId: string;
  /** `YYYY-MM-DD` in the venue's time zone. */
  date: string;
  minDate: string;
  maxDate: string;
  /** Free slots of the chosen court and day, already formatted in the venue's time zone. */
  slots: { key: string; label: string; secondary: string }[];
  selectedSlot?: string;
  /** Stable for one rendered choice, so a double submit repeats the same key. */
  idempotencyKey: string;
  timeZone: string;
  /** This page with the current choice; where sign-in returns to. */
  returnTo: string;
}

export function SlotPicker(props: SlotPickerProps) {
  const t = useTranslations('picker');
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const [state, formAction, pending] = useActionState<HoldState, FormData>(holdSlotAction, {});

  // A taken slot is gone from the refreshed list; the message stays.
  useEffect(() => {
    if (state.error === 'slot-taken') router.refresh();
  }, [state, router]);

  const go = (change: { service?: string; court?: string; date?: string; slot?: string }) => {
    const next = {
      service: props.serviceId,
      court: props.resourceId,
      date: props.date,
      slot: undefined,
      ...change,
    };
    startNavigation(() =>
      router.replace(withParams(`/venues/${props.venueId}`, next), { scroll: false }),
    );
  };

  const message =
    state.error === 'slot-taken'
      ? t('slotTaken')
      : state.error === 'unavailable'
        ? t('unavailable')
        : state.error === 'invalid'
          ? t('invalid')
          : undefined;

  return (
    <section aria-label={t('title')} aria-busy={navigating} className="flex flex-col gap-6">
      <h2 className="m-0 text-xl font-bold">{t('title')}</h2>
      <p className="m-0 text-muted">{t('timeZone', { zone: props.timeZone })}</p>
      <div className="flex flex-wrap gap-4">
        <Select
          label={t('service')}
          options={props.services}
          selectedKey={props.serviceId}
          onSelectionChange={(key) => go({ service: String(key), court: '' })}
        />
        <Select
          label={t('court')}
          options={props.courts}
          selectedKey={props.resourceId}
          onSelectionChange={(key) => go({ court: String(key) })}
        />
      </div>
      <Calendar
        aria-label={t('date')}
        value={parseDate(props.date)}
        minValue={parseDate(props.minDate)}
        maxValue={parseDate(props.maxDate)}
        onChange={(date) => go({ date: date.toString() })}
      />
      <form action={formAction} className="flex flex-col gap-4">
        <input type="hidden" name="venueId" value={props.venueId} />
        <input type="hidden" name="serviceId" value={props.serviceId} />
        <input type="hidden" name="resourceId" value={props.resourceId} />
        <input type="hidden" name="startsAt" value={props.selectedSlot ?? ''} />
        <input type="hidden" name="idempotencyKey" value={props.idempotencyKey} />
        <input type="hidden" name="next" value={props.returnTo} />
        <TimeSlotGrid
          // A fresh grid per court and day, so a stale highlight cannot outlive its slot.
          key={`${props.resourceId}-${props.date}`}
          aria-label={t('slots')}
          slots={props.slots}
          selectedKey={props.selectedSlot ?? null}
          onSelectionChange={(key) => go({ slot: String(key) })}
          emptyMessage={t('noSlots')}
        />
        {message && (
          <p role="alert" className="m-0 text-danger">
            {message}
          </p>
        )}
        <div>
          <Button type="submit" isDisabled={!props.selectedSlot} isPending={pending}>
            {t('book')}
          </Button>
        </div>
      </form>
    </section>
  );
}
