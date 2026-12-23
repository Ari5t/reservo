import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { NoCourts } from '../../../../../../components/no-courts';
import { ServiceForm } from '../../../../../../components/service-form';
import { venueOf } from '../../../../../../server/data';

export default async function NewServicePage({ params }: { params: Promise<{ venueId: string }> }) {
  const { venueId } = await params;
  const venue = await venueOf(venueId, `/venues/${venueId}/services/new`);
  if (venue.archivedAt) redirect(`/venues/${venue.id}/services`);
  const t = await getTranslations('services');
  const courts = venue.resources.filter((r) => !r.archivedAt);
  return (
    <>
      <h2 className="mb-3 mt-0 text-[1.0625rem] font-medium">{t('new')}</h2>
      {courts.length === 0 ? (
        <NoCourts venueId={venue.id} />
      ) : (
        <ServiceForm
          venueId={venue.id}
          currency={venue.currency}
          courts={courts.map(({ id, name }) => ({ id, name }))}
        />
      )}
    </>
  );
}
