import { getTranslations } from 'next-intl/server';
import { EmptyState, Link } from './solune';

/** Instead of a service form, when the venue has no active court. */
export async function NoCourts({ venueId }: { venueId: string }) {
  const t = await getTranslations('services');
  return (
    <EmptyState
      title={t('noCourts')}
      action={
        <Link href={`/venues/${venueId}/courts`} appearance="button">
          {t('courtsLink')}
        </Link>
      }
    />
  );
}
