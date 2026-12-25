import { getTranslations } from 'next-intl/server';
import { ConfirmAction } from '../../../../../components/confirm-action';
import { AddCourt, EditCourt } from '../../../../../components/court-form';
import { SectionHeader } from '../../../../../components/page-header';
import { Badge, EmptyState, Table } from '../../../../../components/solune';
import { archiveCourtAction } from '../../../../../server/court-actions';
import { venueOf } from '../../../../../server/data';

export default async function CourtsPage({ params }: { params: Promise<{ venueId: string }> }) {
  const { venueId } = await params;
  const venue = await venueOf(venueId, `/venues/${venueId}/courts`);
  const t = await getTranslations('courts');
  const status = await getTranslations('status');

  const rows = venue.resources.map(({ id, name, attributes, archivedAt }) => {
    const surface = typeof attributes['surface'] === 'string' ? attributes['surface'] : '';
    const indoor = attributes['indoor'] === true;
    return {
      key: id,
      cells: {
        name: (
          <span className="inline-flex items-center gap-2 whitespace-nowrap font-medium">
            {name}
            {archivedAt && <Badge tone="neutral">{status('archived')}</Badge>}
          </span>
        ),
        surface: surface || '—',
        location: indoor ? t('indoor') : t('outdoor'),
        actions: !archivedAt && !venue.archivedAt && (
          <span className="inline-flex flex-col items-end gap-2 sm:flex-row">
            <EditCourt venueId={venue.id} court={{ id, name, surface, indoor }} />
            <ConfirmAction
              action={archiveCourtAction.bind(null, venue.id, id)}
              label={t('archive')}
              ariaLabel={t('archiveLabel', { name })}
              title={t('archiveTitle', { name })}
              body={t('archiveBody')}
              confirm={t('archiveConfirm')}
              size="sm"
            />
          </span>
        ),
      },
    };
  });

  return (
    <>
      <SectionHeader
        title={t('title')}
        action={!venue.archivedAt && <AddCourt venueId={venue.id} />}
      />
      <Table
        caption={t('title')}
        isCaptionHidden
        columns={[
          { key: 'name', header: t('name'), isRowHeader: true },
          { key: 'surface', header: t('surface') },
          { key: 'location', header: t('location') },
          { key: 'actions', header: t('actions'), isHeaderHidden: true, align: 'end' },
        ]}
        rows={rows}
        empty={<EmptyState title={t('empty')} />}
      />
    </>
  );
}
