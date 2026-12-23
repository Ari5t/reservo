import { venueStatuses } from '@reservo/contracts';
import { unwrap } from '@reservo/web-session/server';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { VenueStatusBadge } from '../../../components/venue-status-badge';
import { formatDay } from '../../../lib/format';
import { listVenues } from '../../../server/data';

export async function generateMetadata() {
  return { title: (await getTranslations('venues'))('title') };
}

const filters = ['pending', 'active', 'rejected', 'suspended', 'all'] as const;

const hrefOf = (filter: string, cursor?: string) => {
  const query = new URLSearchParams();
  if (filter !== 'pending') query.set('status', filter);
  if (cursor) query.set('cursor', cursor);
  return query.size ? `/venues?${query}` : '/venues';
};

export default async function VenuesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; cursor?: string }>;
}) {
  const t = await getTranslations('venues');
  const status = await getTranslations('status');
  const query = await searchParams;
  const filter = filters.find((f) => f === query.status) ?? 'pending';
  const cursor = typeof query.cursor === 'string' ? query.cursor : undefined;
  const { items, nextCursor } = unwrap(
    await listVenues(
      venueStatuses.find((s) => s === filter),
      cursor,
    ),
    hrefOf(filter, cursor),
  );

  return (
    <>
      <h1 className="mb-4 mt-0 font-display text-4xl font-semibold">{t('title')}</h1>
      <nav aria-label={t('filter')} className="mb-4">
        <ul className="m-0 flex list-none flex-wrap gap-4 p-0">
          {filters.map((f) => (
            <li key={f}>
              <Link
                href={hrefOf(f)}
                aria-current={f === filter ? 'page' : undefined}
                className={f === filter ? 'font-semibold' : ''}
              >
                {f === 'all' ? t('all') : status(f)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {items.length === 0 ? (
        <p>{filter === 'pending' && !cursor ? t('queueEmpty') : t('empty')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <caption className="mb-2 text-left text-muted">{t('caption')}</caption>
            <thead>
              <tr className="border-b border-border text-sm text-muted">
                {(['name', 'category', 'status', 'created'] as const).map((key) => (
                  <th key={key} scope="col" className="px-3 py-2">
                    {t(key)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((venue) => (
                <tr key={venue.id} className="border-b border-border">
                  <td className="px-3 py-2">
                    <Link href={`/venues/${venue.id}`}>{venue.name}</Link>
                  </td>
                  <td className="px-3 py-2">{venue.category}</td>
                  <td className="px-3 py-2">
                    <VenueStatusBadge status={venue.status} />
                  </td>
                  <td className="px-3 py-2">{formatDay(venue.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-6 flex gap-4">
        {cursor && <Link href={hrefOf(filter)}>{t('first')}</Link>}
        {nextCursor && <Link href={hrefOf(filter, nextCursor)}>{t('next')}</Link>}
      </p>
    </>
  );
}
