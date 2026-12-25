import { widgetBlocks, type WidgetBlock } from '@reservo/contracts';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { unwrap } from '@reservo/web-session/server';
import { BookButton } from '../../../../components/book-button';
import { BookingWidget } from '../../../../components/booking-widget';
import { withParams } from '../../../../lib/cursors';
import { dateWindow } from '../../../../lib/dates';
import { formatDate, formatMoney, formatTime } from '../../../../lib/format';
import { resolveChoice } from '../../../../lib/picker';
import { widgetParams, widgetStyle, widgetTheme, type WidgetQuery } from '../../../../lib/widget';
import { getUpcoming, type Venue } from '../../../../server/data';
import { slotChoice, type SlotQuery } from '../../../../server/slot-choice';
import { venueOf } from '../../../../server/venue-lookup';

const SHOWN_SLOTS = 6;

type Params = { venueId: string; block: string };
type Query = WidgetQuery & SlotQuery;

/** The service the availability and button blocks go by; undefined when nothing can be booked. */
const firstChoice = (venue: Venue) =>
  resolveChoice(
    venue.services.filter((s) => !s.archivedAt),
    new Set(venue.resources.filter((r) => !r.archivedAt).map((r) => r.id)),
    {},
  );

export default async function WidgetPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Query>;
}) {
  const { venueId, block } = await params;
  if (!widgetBlocks.includes(block as WidgetBlock)) notFound();
  const query = await searchParams;
  const kept = widgetParams(query);
  const style = widgetStyle(widgetTheme(kept.theme), kept.accent, kept.radius);
  const t = await getTranslations('widget');

  const venue = await venueOf(venueId);
  const choice = venue && !venue.archivedAt ? firstChoice(venue) : undefined;
  const path = withParams(`/embed/${venueId}/${block}`, kept);
  const bookHref = (slot: Record<string, string> = {}) =>
    withParams('/book', { venue: venueId, ...slot, origin: kept.origin });

  let content;
  if (!venue || !choice) {
    content = <p className="m-0">{t('unavailable')}</p>;
  } else if (block === 'button') {
    content = <BookButton href={bookHref()} label={t('bookNow')} />;
  } else if (block === 'booking') {
    // Something can be booked, so there is a choice to make.
    const prepared = (await slotChoice(venue, query, path))!;
    const { serviceId: service, resourceId: court, date, selectedSlot: slot } = prepared;
    content = (
      <BookingWidget
        {...prepared}
        path={path}
        {...(slot && { bookHref: bookHref({ service, court, date, slot }) })}
      />
    );
  } else {
    const { min, max } = dateWindow(venue.timeZone);
    const { slots, currency } = unwrap(
      await getUpcoming(venueId, { serviceId: choice.serviceId, from: min, to: max }),
      path,
    );
    const next = [...slots]
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
      .slice(0, SHOWN_SLOTS);
    content = (
      <section aria-labelledby="next-slots">
        <h2 id="next-slots" className="m-0 font-display text-2xl font-semibold">
          {t('nextSlots')}
        </h2>
        {next.length === 0 ? (
          <p className="mb-0">{t('noUpcoming')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0 pt-3">
            {next.map((slot) => {
              const court = venue.resources.find((r) => r.id === slot.resourceId)?.name ?? '';
              const day = formatDate(slot.start, venue.timeZone);
              const time = `${formatTime(slot.start, venue.timeZone)}–${formatTime(slot.end, venue.timeZone)}`;
              return (
                <li
                  key={`${slot.resourceId}-${slot.start}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2"
                >
                  <span>
                    <span className="font-display text-lg font-semibold">{time}</span> {day}
                    <span className="block text-sm text-muted">
                      {court} · {formatMoney(slot.price, currency)}
                    </span>
                  </span>
                  <BookButton
                    href={bookHref({
                      service: choice.serviceId,
                      court: slot.resourceId,
                      // The slot's own day in the venue's zone.
                      date: dateWindow(venue.timeZone, new Date(slot.start)).min,
                      slot: slot.start,
                    })}
                    label={t('book')}
                    aria-label={t('bookSlot', { court, date: day, time })}
                  />
                </li>
              );
            })}
          </ul>
        )}
        <p className="mb-0 mt-2 text-sm text-muted">
          {(await getTranslations('picker'))('timeZone', { zone: venue.timeZone })}
        </p>
      </section>
    );
  }

  return (
    <>
      {style && <style>{style}</style>}
      {content}
    </>
  );
}
