'use client';

import { parseDate } from '@internationalized/date';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { withParams } from '../lib/cursors';
import { Button, Calendar, ChipGroup, DateStrip, Dialog, TimeSlotGrid } from './solune';

interface Option {
  key: string;
  label: string;
}

/** The choice of service, court, date and slot, as the server prepared it. */
export interface SlotChoiceProps {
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
  timeZone: string;
}

/**
 * Every change of the choice is a navigation to `path` with the new choice; parameters already in
 * `path` are kept.
 */
export function useSlotNavigation(path: string, current: SlotChoiceProps) {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const go = (change: { service?: string; court?: string; date?: string; slot?: string }) => {
    const next = {
      service: current.serviceId,
      court: current.resourceId,
      date: current.date,
      slot: undefined,
      ...change,
    };
    startNavigation(() => router.replace(withParams(path, next), { scroll: false }));
  };
  return { go, navigating };
}

export function SlotChoice({
  go,
  ...props
}: SlotChoiceProps & { go: ReturnType<typeof useSlotNavigation>['go'] }) {
  const t = useTranslations('picker');
  return (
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
  );
}

export function SlotSummary({ summary }: { summary: SlotChoiceProps['summary'] }) {
  const t = useTranslations('picker');
  if (!summary) return <p className="m-0 text-sm text-muted">{t('chooseSlot')}</p>;
  return (
    <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
      <dt className="text-muted">{t('court')}</dt>
      <dd className="m-0">{summary.court}</dd>
      <dt className="text-muted">{t('date')}</dt>
      <dd className="m-0">{summary.date}</dd>
      <dt className="text-muted">{t('time')}</dt>
      <dd className="m-0 font-display text-lg font-semibold">{summary.time}</dd>
      <dt className="text-muted">{t('total')}</dt>
      <dd className="m-0 font-display text-lg font-semibold">{summary.total}</dd>
    </dl>
  );
}
