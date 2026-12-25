import { OWNER_BLOCKED } from '@reservo/contracts';
import NextLink from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ConfirmAction } from '../../../../components/confirm-action';
import { SectionHeader } from '../../../../components/page-header';
import { ResubmitVenue } from '../../../../components/resubmit-venue';
import { Alert, Card } from '../../../../components/solune';
import { VenueForm } from '../../../../components/venue-form';
import { missingItems } from '../../../../lib/missing';
import { venueOf } from '../../../../server/data';
import { archiveVenueAction } from '../../../../server/venue-actions';

const links = { courts: 'courts', services: 'services', hours: 'schedule' } as const;
const tones = { pending: 'info', active: 'success', rejected: 'danger', suspended: 'warning' };

export default async function VenuePage({ params }: { params: Promise<{ venueId: string }> }) {
  const venue = await venueOf((await params).venueId);
  const t = await getTranslations('venue');
  const archived = Boolean(venue.archivedAt);
  const missing = archived ? [] : missingItems(venue);
  const city = typeof venue.attributes['city'] === 'string' ? venue.attributes['city'] : '';

  return (
    <>
      <div className="mb-6 flex flex-col gap-3">
        <Alert
          tone={archived ? 'info' : (tones[venue.status] as 'info')}
          title={archived ? t('archived') : t(`status.${venue.status}`)}
        >
          {venue.statusReason && (
            <p className="m-0">
              {t('reason')}{' '}
              {venue.statusReason === OWNER_BLOCKED ? t('ownerBlocked') : venue.statusReason}
            </p>
          )}
        </Alert>
        <ResubmitVenue venueId={venue.id} offered={!archived && venue.status === 'rejected'} />
        {missing.length > 0 && (
          <Alert tone="warning" title={t('missing')}>
            <ul className="m-0 pl-5">
              {missing.map((item) => (
                <li key={item}>
                  <NextLink href={`/venues/${venue.id}/${links[item]}`}>
                    {t(`add.${item}`)}
                  </NextLink>
                </li>
              ))}
            </ul>
          </Alert>
        )}
      </div>

      <div className="max-w-md">
        <Card>
          <SectionHeader title={t('details')} />
          {archived ? (
            <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
              <dt className="text-muted">{t('city')}</dt>
              <dd className="m-0">{city || '—'}</dd>
            </dl>
          ) : (
            <VenueForm venue={{ id: venue.id, name: venue.name, category: venue.category, city }} />
          )}
        </Card>
      </div>

      {!archived && (
        <section className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
          <div>
            <h2 className="m-0 text-[1.0625rem] font-medium">{t('archiveConfirm')}</h2>
            <p className="mb-0 mt-1 text-muted">{t('archiveBody')}</p>
          </div>
          <ConfirmAction
            action={archiveVenueAction.bind(null, venue.id)}
            label={t('archive')}
            title={t('archiveTitle')}
            body={t('archiveBody')}
            confirm={t('archiveConfirm')}
          />
        </section>
      )}
    </>
  );
}
