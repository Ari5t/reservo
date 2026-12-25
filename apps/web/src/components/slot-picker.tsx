'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useActionState, useEffect } from 'react';
import { holdSlotAction, type HoldState } from '../server/booking-actions';
import { SlotChoice, type SlotChoiceProps, SlotSummary, useSlotNavigation } from './slot-choice';
import { Button, Card } from './solune';

export interface SlotPickerProps extends SlotChoiceProps {
  venueId: string;
  /** Stable for one rendered choice, so a double submit repeats the same key. */
  idempotencyKey: string;
  /** This page with the current choice; where sign-in returns to. */
  returnTo: string;
  /** Why a hold made right after sign-in did not happen; set by the sign-in actions. */
  notice?: 'slot-taken' | 'owner-cannot-book';
}

export function SlotPicker(props: SlotPickerProps) {
  const t = useTranslations('picker');
  const router = useRouter();
  const { go, navigating } = useSlotNavigation(`/venues/${props.venueId}`, props);
  const [state, formAction, pending] = useActionState<HoldState, FormData>(holdSlotAction, {});

  // A taken slot is gone from the refreshed list; the message stays.
  useEffect(() => {
    if (state.error === 'slot-taken') router.refresh();
  }, [state, router]);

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
        <SlotChoice {...props} go={go} />
        <div className="lg:sticky lg:top-6">
          <Card>
            <h3 className="m-0 mb-3 text-[1.0625rem] font-medium">{t('summary')}</h3>
            <SlotSummary summary={props.summary} />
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
