import { getTranslations } from 'next-intl/server';
import { ConfirmAction } from '../../../../../components/confirm-action';
import { CourtForm, EditCourt } from '../../../../../components/court-form';
import { Badge } from '../../../../../components/solune';
import { archiveCourtAction } from '../../../../../server/court-actions';
import { venueOf } from '../../../../../server/data';

export default async function CourtsPage({ params }: { params: Promise<{ venueId: string }> }) {
  const { venueId } = await params;
  const venue = await venueOf(venueId, `/venues/${venueId}/courts`);
  const t = await getTranslations('courts');
  const status = await getTranslations('status');
  const heading = 'mb-3 mt-0 text-[1.0625rem] font-medium';

  return (
    <>
      <section className="mb-6">
        <h2 className={heading}>{t('title')}</h2>
        {venue.resources.length === 0 ? (
          <p>{t('empty')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {venue.resources.map(({ id, name, attributes, archivedAt }) => {
              const surface =
                typeof attributes['surface'] === 'string' ? attributes['surface'] : '';
              const indoor = attributes['indoor'] === true;
              return (
                <li key={id} className="flex flex-wrap items-center gap-3">
                  <span className="font-medium">{name}</span>
                  <span className="text-muted">
                    {[surface, indoor ? t('indoor') : t('outdoor')].filter(Boolean).join(', ')}
                  </span>
                  {archivedAt && <Badge tone="neutral">{status('archived')}</Badge>}
                  {!archivedAt && !venue.archivedAt && (
                    <>
                      <EditCourt venueId={venue.id} court={{ id, name, surface, indoor }} />
                      <ConfirmAction
                        action={archiveCourtAction.bind(null, venue.id, id)}
                        label={t('archive')}
                        ariaLabel={t('archiveLabel', { name })}
                        title={t('archiveTitle', { name })}
                        body={t('archiveBody')}
                        confirm={t('archiveConfirm')}
                      />
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {!venue.archivedAt && (
        <section>
          <h2 className={heading}>{t('newTitle')}</h2>
          <CourtForm venueId={venue.id} />
        </section>
      )}
    </>
  );
}
