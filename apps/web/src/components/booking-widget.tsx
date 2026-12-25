'use client';

import { useTranslations } from 'next-intl';
import { BookButton } from './book-button';
import { SlotChoice, type SlotChoiceProps, SlotSummary, useSlotNavigation } from './slot-choice';
import { Card } from './solune';

export function BookingWidget({
  path,
  bookHref,
  ...choice
}: SlotChoiceProps & { path: string; bookHref?: string }) {
  const t = useTranslations('picker');
  const tw = useTranslations('widget');
  const { go, navigating } = useSlotNavigation(path, choice);
  return (
    <section aria-label={t('title')} aria-busy={navigating} className="flex flex-col gap-4">
      <p className="m-0 text-sm text-muted">{t('timeZone', { zone: choice.timeZone })}</p>
      <SlotChoice {...choice} go={go} />
      <Card>
        <div className="flex flex-col gap-3">
          <SlotSummary summary={choice.summary} />
          <BookButton href={bookHref} label={tw('book')} isDisabled={!bookHref || navigating} />
        </div>
      </Card>
    </section>
  );
}
