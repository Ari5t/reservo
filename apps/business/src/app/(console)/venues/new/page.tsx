import { getTranslations } from 'next-intl/server';
import { VenueForm } from '../../../../components/venue-form';

export async function generateMetadata() {
  return { title: (await getTranslations('venues'))('new') };
}

export default async function NewVenuePage() {
  const t = await getTranslations('venues');
  return (
    <>
      <h1 className="mb-4 mt-0 font-display text-4xl font-semibold">{t('new')}</h1>
      <VenueForm timeZones={Intl.supportedValuesOf('timeZone')} />
    </>
  );
}
