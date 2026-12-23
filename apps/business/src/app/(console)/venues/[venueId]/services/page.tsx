import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { NoCourts } from '../../../../../components/no-courts';
import { Badge } from '../../../../../components/solune';
import { formatMoney } from '../../../../../lib/money';
import { venueOf } from '../../../../../server/data';

export default async function ServicesPage({ params }: { params: Promise<{ venueId: string }> }) {
  const { venueId } = await params;
  const venue = await venueOf(venueId, `/venues/${venueId}/services`);
  const t = await getTranslations('services');
  const status = await getTranslations('status');
  const courts = new Map(venue.resources.map((r) => [r.id, r.name]));
  const hasCourt = venue.resources.some((r) => !r.archivedAt);
  const base = `/venues/${venue.id}/services`;

  return (
    <>
      <h2 className="mb-3 mt-0 text-[1.0625rem] font-medium">{t('title')}</h2>
      {!venue.archivedAt &&
        (hasCourt ? (
          <p className="mb-4 mt-0">
            <Link href={`${base}/new`}>{t('new')}</Link>
          </p>
        ) : (
          <NoCourts venueId={venue.id} />
        ))}
      {venue.services.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {venue.services.map((service) => (
            <li key={service.id}>
              <Link href={`${base}/${service.id}`} className="font-medium">
                {service.name}
              </Link>{' '}
              {service.archivedAt && <Badge tone="neutral">{status('archived')}</Badge>}
              <span className="block">
                {t('summary', {
                  minutes: service.durationMinutes,
                  players: service.capacity,
                  price: formatMoney(service.basePrice, venue.currency),
                })}
              </span>
              <span className="block text-sm text-muted">
                {t('courtList', {
                  courts:
                    service.resourceIds.map((id) => courts.get(id) ?? id).join(', ') || t('none'),
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
