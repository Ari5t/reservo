import { getTranslations } from 'next-intl/server';
import { PageHeader } from '../../../../components/page-header';
import { Card } from '../../../../components/solune';
import { VenueForm } from '../../../../components/venue-form';

export async function generateMetadata() {
  return { title: (await getTranslations('venues'))('new') };
}

export default async function NewVenuePage() {
  const t = await getTranslations('venues');
  return (
    <>
      <PageHeader title={t('new')} />
      <div className="max-w-md">
        <Card>
          <VenueForm timeZones={Intl.supportedValuesOf('timeZone')} />
        </Card>
      </div>
    </>
  );
}
