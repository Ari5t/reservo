'use client';

import { parseDate } from '@internationalized/date';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useActionState, useEffect, useTransition } from 'react';
import { withParams } from '../lib/cursors';
import { holdSlotAction, type HoldState } from '../server/booking-actions';
import { Button, Calendar, Card, ChipGroup, DateStrip, Dialog, TimeSlotGrid } from './solune';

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
  /** Today in the venue's zone: where the date strip starts. */
  minDate: string;
  maxDate: string;
  /** Free slots of the chosen court and day by part of the day, formatted in the venue's zone. */
  groups: {
    key: string;
    label: string;
    badge?: string;
    slots: { key: string; label: string; secondary: string; isPeak: boolean }[];
  }[];
  selectedSlot?: string;
  /** The chosen slot, formatted for the summary; absent while nothing is chosen. */
  summary?: { court: string; date: string; time: string; total: string };
  /** Stable for one rendered choice, so a double submit repeats the same key. */
  idempotencyKey: string;
  timeZone: string;
  /** This page with the current choice; where sign-in returns to. */
  returnTo: string;
  /** Why a hold made right after sign-in did not happen; set by the sign-in actions. */
  notice?: 'slot-taken' | 'owner-cannot-book';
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
      : state.error === 'forbidden'
        ? t('ownerCannotBook')
        : !state.error && props.notice
          ? t(props.notice === 'slot-taken' ? 'slotTaken' : 'ownerCannotBook')
          : state.error === 'unavailable'
            ? t('unavailable')
            : state.error === 'invalid'
              ? t('invalid')
              : undefined;

  return (
    <section aria-label={t('title')} aria-busy={navigating} className="flex flex-col gap-4">
      <h2 className="m-0 font-display text-3xl font-semibold">{t('title')}</h2>
      <p className="m-0 text-sm text-muted">{t('timeZone', { zone: props.timeZone })}</p>
      <form
        action={formAction}
        className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start"
      >
        <input type="hidden" name="venueId" value={props.venueId} />
        <input type="hidden" name="serviceId" value={props.serviceId} />
        <input type="hidden" name="resourceId" value={props.resourceId} />
        <input type="hidden" name="startsAt" value={props.selectedSlot ?? ''} />
        <input type="hidden" name="idempotencyKey" value={props.idempotencyKey} />
        <input type="hidden" name="next" value={props.returnTo} />
        <div className="flex flex-col gap-6">
          <ChipGroup
            label={t('service')}
            chips={props.services}
            selectedKey={props.serviceId}
            onSelectionChange={(key) => go({ service: key, court: '' })}
          />
          <ChipGroup
            label={t('court')}
            chips={props.courts}
            selectedKey={props.resourceId}
            onSelectionChange={(key) => go({ court: key })}
          />
          <div className="flex flex-col gap-2">
            <DateStrip
              label={t('date')}
              startDate={parseDate(props.minDate)}
              minValue={parseDate(props.minDate)}
              maxValue={parseDate(props.maxDate)}
              value={parseDate(props.date)}
              onChange={(date) => go({ date: date.toString() })}
            />
            <div>
              <Dialog
                title={t('moreDates')}
                trigger={<Button variant="ghost">{t('moreDates')}</Button>}
              >
                {(close) => (
                  <Calendar
                    aria-label={t('date')}
                    value={parseDate(props.date)}
                    minValue={parseDate(props.minDate)}
                    maxValue={parseDate(props.maxDate)}
                    onChange={(date) => {
                      go({ date: date.toString() });
                      close();
                    }}
                  />
                )}
              </Dialog>
            </div>
          </div>
          <TimeSlotGrid
            // A fresh grid per court and day, so a stale highlight cannot outlive its slot.
            key={`${props.resourceId}-${props.date}`}
            aria-label={t('slots')}
            {...(props.groups.length > 0
              ? {
                  groups: props.groups.map((g) => ({
                    key: g.key,
                    label: g.label,
                    ...(g.badge && { badge: { label: g.badge, tone: 'peak' as const } }),
                    slots: g.slots,
                  })),
                }
              : { slots: [] })}
            selectedKey={props.selectedSlot ?? null}
            onSelectionChange={(key) => go({ slot: String(key) })}
            emptyMessage={t('noSlots')}
          />
        </div>
        <div className="lg:sticky lg:top-6">
          <Card>
            <h3 className="m-0 mb-3 text-[1.0625rem] font-medium">{t('summary')}</h3>
            {props.summary ? (
              <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted">{t('court')}</dt>
                <dd className="m-0">{props.summary.court}</dd>
                <dt className="text-muted">{t('date')}</dt>
                <dd className="m-0">{props.summary.date}</dd>
                <dt className="text-muted">{t('time')}</dt>
                <dd className="m-0 font-display text-lg font-semibold">{props.summary.time}</dd>
                <dt className="text-muted">{t('total')}</dt>
                <dd className="m-0 font-display text-lg font-semibold">{props.summary.total}</dd>
              </dl>
            ) : (
              <p className="m-0 text-sm text-muted">{t('chooseSlot')}</p>
            )}
            {message && (
              <p role="alert" className="mb-0 mt-3 text-danger">
                {message}
              </p>
            )}
            <p className="mb-3 mt-3 text-sm text-muted">{t('holdNote')}</p>
            <Button type="submit" size="lg" isDisabled={!props.selectedSlot} isPending={pending}>
              {t('book')}
            </Button>
          </Card>
        </div>
      </form>
    </section>
  );
}
