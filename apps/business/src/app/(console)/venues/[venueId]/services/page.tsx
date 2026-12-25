import { getTranslations } from 'next-intl/server';
import { NoCourts } from '../../../../../components/no-courts';
import { SectionHeader } from '../../../../../components/page-header';
import { Badge, EmptyState, Link, Table } from '../../../../../components/solune';
import { formatMoney } from '../../../../../lib/money';
import { venueOf } from '../../../../../server/data';

export default async function ServicesPage({ params }: { params: Promise<{ venueId: string }> }) {
  const { venueId } = await params;
  const venue = await venueOf(venueId, `/venues/${venueId}/services`);
  const t = await getTranslations('services');
  const status = await getTranslations('status');
  const courts = new Map(venue.resources.map((r) => [r.id, r.name]));
  const hasCourt = venue.resources.some((r) => !r.archivedAt);
  const canAdd = !venue.archivedAt && hasCourt;
  const needsCourt = !venue.archivedAt && !hasCourt;
  const base = `/venues/${venue.id}/services`;

  const rows = venue.services.map((service) => ({
    key: service.id,
    cells: {
      name: (
        <span className="inline-flex items-center gap-2 whitespace-nowrap font-medium">
          <Link href={`${base}/${service.id}`}>{service.name}</Link>
          {service.archivedAt && <Badge tone="neutral">{status('archived')}</Badge>}
        </span>
      ),
      duration: t('minutes', { minutes: service.durationMinutes }),
      players: service.capacity,
      price: formatMoney(service.basePrice, venue.currency),
      courts: service.resourceIds.map((id) => courts.get(id) ?? id).join(', ') || t('none'),
    },
  }));

  return (
    <>
      <SectionHeader
        title={t('title')}
        action={
          canAdd && (
            <Link href={`${base}/new`} appearance="button">
              {t('new')}
            </Link>
          )
        }
      />
      {needsCourt && (
        <div className="mb-4">
          <NoCourts venueId={venue.id} />
        </div>
      )}
      {!(needsCourt && rows.length === 0) && (
        <Table
          caption={t('title')}
          isCaptionHidden
          columns={[
            { key: 'name', header: t('name'), isRowHeader: true },
            { key: 'duration', header: t('duration'), align: 'end' },
            { key: 'players', header: t('players'), align: 'end' },
            { key: 'price', header: t('price'), align: 'end' },
            { key: 'courts', header: t('courts') },
          ]}
          rows={rows}
          empty={<EmptyState title={t('empty')} />}
        />
      )}
    </>
  );
}
