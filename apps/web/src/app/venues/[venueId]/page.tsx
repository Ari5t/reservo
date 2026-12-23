import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { SlotPicker } from '../../../components/slot-picker';
import { CourtCover } from '../../../components/court-cover';
import { withParams } from '../../../lib/cursors';
import { dateWindow, resolveDate } from '../../../lib/dates';
import { formatDate, formatMoney, formatTime } from '../../../lib/format';
import { groupByPartOfDay, isPeak, resolveChoice } from '../../../lib/picker';
import { getAvailability, getVenue } from '../../../server/data';
import { unwrap } from '@reservo/web-session/server';

type Params = { venueId: string };
type Query = {
  service?: string;
  court?: string;
  date?: string;
  slot?: string;
  notice?: string;
};

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const outcome = await getVenue((await params).venueId);
  return outcome.kind === 'ok' ? { title: outcome.data.name } : {};
}

export default async function VenuePage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Query>;
}) {
  const t = await getTranslations('venue');
  const { venueId } = await params;
  const query = await searchParams;
  const path = `/venues/${venueId}`;
  const venue = unwrap(await getVenue(venueId), path);
  if (venue.archivedAt) notFound();

  const services = venue.services.filter((s) => !s.archivedAt);
  const courts = venue.resources.filter((r) => !r.archivedAt);
  const choice = resolveChoice(services, new Set(courts.map((c) => c.id)), {
    service: query.service,
    court: query.court,
  });

  let picker = null;
  if (choice) {
    const window = dateWindow(venue.timeZone);
    const date = resolveDate(query.date, window);
    const availability = unwrap(await getAvailability(venueId, { ...choice, date }), path);
    const service = services.find((s) => s.id === choice.serviceId);
    const tp = await getTranslations('picker');
    const groups = groupByPartOfDay(availability.slots, venue.timeZone).map(({ part, slots }) => {
      const items = slots.map((s) => ({
        key: s.start,
        label: formatTime(s.start, venue.timeZone),
        secondary: formatMoney(s.price, availability.currency),
        isPeak: service ? isPeak(s.price, service.basePrice) : false,
      }));
      return {
        key: part,
        label: tp(part),
        ...(items.some((i) => i.isPeak) && { badge: tp('peak') }),
        slots: items,
      };
    });
    const chosen = availability.slots.find((s) => s.start === query.slot);
    const selectedSlot = chosen?.start;
    const courtsOfService = courts.filter((c) => service?.resourceIds.includes(c.id));
    picker = (
      <SlotPicker
        venueId={venueId}
        services={services.map((s) => ({
          key: s.id,
          label: t('serviceChip', {
            name: s.name,
            minutes: s.durationMinutes,
            price: formatMoney(s.basePrice, venue.currency),
          }),
        }))}
        courts={courtsOfService.map((c) => ({ key: c.id, label: c.name }))}
        serviceId={choice.serviceId}
        resourceId={choice.resourceId}
        date={date}
        minDate={window.min}
        maxDate={window.max}
        groups={groups}
        {...(chosen && {
          selectedSlot: chosen.start,
          summary: {
            court: courtsOfService.find((c) => c.id === choice.resourceId)?.name ?? '',
            date: formatDate(chosen.start, venue.timeZone),
            time: `${formatTime(chosen.start, venue.timeZone)}–${formatTime(chosen.end, venue.timeZone)}`,
            total: formatMoney(chosen.price, availability.currency),
          },
        })}
        idempotencyKey={crypto.randomUUID()}
        {...((query.notice === 'slot-taken' || query.notice === 'owner-cannot-book') && {
          notice: query.notice,
        })}
        timeZone={venue.timeZone}
        returnTo={withParams(path, {
          service: choice.serviceId,
          court: choice.resourceId,
          date,
          slot: selectedSlot,
        })}
      />
    );
  }

  const city = typeof venue.attributes['city'] === 'string' ? venue.attributes['city'] : undefined;
  return (
    <>
      <div className="mb-6 overflow-hidden rounded-lg border border-border">
        <CourtCover category={venue.category} />
      </div>
      <h1 className="mb-1 mt-0 font-display text-4xl font-semibold">{venue.name}</h1>
      <p className="mb-8 mt-0 text-muted">{[venue.category, city].filter(Boolean).join(' · ')}</p>
      {picker ?? <p>{t('nothingToBook')}</p>}
    </>
  );
}
