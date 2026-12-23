import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

/** Instead of a service form, when the venue has no active court. */
export async function NoCourts({ venueId }: { venueId: string }) {
  const t = await getTranslations('services');
  return (
    <p>
      {t('noCourts')} <Link href={`/venues/${venueId}/courts`}>{t('courtsLink')}</Link>
    </p>
  );
}
