import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { SlotPicker } from '../../../components/slot-picker';
import { Card } from '../../../components/solune';
import { withParams } from '../../../lib/cursors';
import { dateWindow, resolveDate } from '../../../lib/dates';
import { formatMoney, formatTime } from '../../../lib/format';
import { resolveChoice } from '../../../lib/picker';
import { getAvailability, getVenue } from '../../../server/data';
import { unwrap } from '../../../server/unwrap';

type Params = { venueId: string };
type Query = { service?: string; court?: string; date?: string; slot?: string };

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
    const slots = availability.slots.map((s) => ({
      key: s.start,
      label: formatTime(s.start, venue.timeZone),
      secondary: formatMoney(s.price, availability.currency),
    }));
    const selectedSlot = slots.find((s) => s.key === query.slot)?.key;
    const courtsOfService = courts.filter((c) =>
      services.find((s) => s.id === choice.serviceId)?.resourceIds.includes(c.id),
    );
    picker = (
      <SlotPicker
        venueId={venueId}
        services={services.map((s) => ({ key: s.id, label: s.name }))}
        courts={courtsOfService.map((c) => ({ key: c.id, label: c.name }))}
        serviceId={choice.serviceId}
        resourceId={choice.resourceId}
        date={date}
        minDate={window.min}
        maxDate={window.max}
        slots={slots}
        {...(selectedSlot && { selectedSlot })}
        idempotencyKey={crypto.randomUUID()}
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

  return (
    <>
      <h1 className="mb-1 mt-0 text-2xl font-bold">{venue.name}</h1>
      <p className="mb-6 mt-0 text-muted">{venue.category}</p>
      <div className="mb-8 grid gap-4 sm:grid-cols-2">
        <Card>
          <h2 className="mb-2 mt-0 text-lg">{t('services')}</h2>
          <ul className="m-0 list-none p-0">
            {services.map((s) => (
              <li key={s.id}>
                {t('serviceLine', {
                  name: s.name,
                  minutes: s.durationMinutes,
                  price: formatMoney(s.basePrice, venue.currency),
                })}
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="mb-2 mt-0 text-lg">{t('courts')}</h2>
          <ul className="m-0 list-none p-0">
            {courts.map((c) => (
              <li key={c.id}>{c.name}</li>
            ))}
          </ul>
        </Card>
      </div>
      {picker ?? <p>{t('nothingToBook')}</p>}
    </>
  );
}
