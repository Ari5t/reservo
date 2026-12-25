import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { NoCourts } from '../../../../../../components/no-courts';
import { SectionHeader } from '../../../../../../components/page-header';
import { ServiceForm } from '../../../../../../components/service-form';
import { Card } from '../../../../../../components/solune';
import { venueOf } from '../../../../../../server/data';

export default async function NewServicePage({ params }: { params: Promise<{ venueId: string }> }) {
  const { venueId } = await params;
  const venue = await venueOf(venueId, `/venues/${venueId}/services/new`);
  if (venue.archivedAt) redirect(`/venues/${venue.id}/services`);
  const t = await getTranslations('services');
  const courts = venue.resources.filter((r) => !r.archivedAt);
  return (
    <>
      <SectionHeader title={t('new')} />
      {courts.length === 0 ? (
        <NoCourts venueId={venue.id} />
      ) : (
        <div className="max-w-2xl">
          <Card>
            <ServiceForm
              venueId={venue.id}
              currency={venue.currency}
              courts={courts.map(({ id, name }) => ({ id, name }))}
            />
          </Card>
        </div>
      )}
    </>
  );
}
