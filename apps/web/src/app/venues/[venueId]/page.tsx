import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { SlotPicker } from '../../../components/slot-picker';
import { CourtCover } from '../../../components/court-cover';
import { withParams } from '../../../lib/cursors';
import { getVenue } from '../../../server/data';
import { slotChoice } from '../../../server/slot-choice';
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

  const prepared = await slotChoice(venue, query, path);
  const picker = prepared && (
    <SlotPicker
      venueId={venueId}
      {...prepared}
      idempotencyKey={crypto.randomUUID()}
      {...((query.notice === 'slot-taken' || query.notice === 'owner-cannot-book') && {
        notice: query.notice,
      })}
      returnTo={withParams(path, {
        service: prepared.serviceId,
        court: prepared.resourceId,
        date: prepared.date,
        slot: prepared.selectedSlot,
      })}
    />
  );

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
