import { OWNER_BLOCKED } from '@reservo/contracts';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ConfirmAction } from '../../../../components/confirm-action';
import { ResubmitVenue } from '../../../../components/resubmit-venue';
import { VenueForm } from '../../../../components/venue-form';
import { missingItems } from '../../../../lib/missing';
import { venueOf } from '../../../../server/data';
import { archiveVenueAction } from '../../../../server/venue-actions';

const links = { courts: 'courts', services: 'services', hours: 'schedule' } as const;

export default async function VenuePage({ params }: { params: Promise<{ venueId: string }> }) {
  const venue = await venueOf((await params).venueId);
  const t = await getTranslations('venue');
  const archived = Boolean(venue.archivedAt);
  const missing = archived ? [] : missingItems(venue);
  const city = typeof venue.attributes['city'] === 'string' ? venue.attributes['city'] : '';
  const heading = 'mb-2 mt-0 text-[1.0625rem] font-medium';

  return (
    <>
      <p className="mb-3 mt-0">{archived ? t('archived') : t(`status.${venue.status}`)}</p>
      {venue.statusReason && (
        <p className="mb-3 mt-0">
          {t('reason')}{' '}
          {venue.statusReason === OWNER_BLOCKED ? t('ownerBlocked') : venue.statusReason}
        </p>
      )}
      <ResubmitVenue venueId={venue.id} offered={!archived && venue.status === 'rejected'} />

      {missing.length > 0 && (
        <section className="mb-6">
          <h2 className={heading}>{t('missing')}</h2>
          <ul className="m-0 pl-5">
            {missing.map((item) => (
              <li key={item}>
                <Link href={`/venues/${venue.id}/${links[item]}`}>{t(`add.${item}`)}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mb-6">
        <h2 className={heading}>{t('details')}</h2>
        {archived ? (
          <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
            <dt className="text-muted">{t('city')}</dt>
            <dd className="m-0">{city || '—'}</dd>
          </dl>
        ) : (
          <VenueForm venue={{ id: venue.id, name: venue.name, category: venue.category, city }} />
        )}
      </section>

      {!archived && (
        <ConfirmAction
          action={archiveVenueAction.bind(null, venue.id)}
          label={t('archive')}
          title={t('archiveTitle')}
          body={t('archiveBody')}
          confirm={t('archiveConfirm')}
        />
      )}
    </>
  );
}
