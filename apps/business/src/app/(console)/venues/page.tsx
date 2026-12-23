import { unwrap } from '@reservo/web-session/server';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Card } from '../../../components/solune';
import { VenueStatusBadge } from '../../../components/venue-status-badge';
import { listVenues } from '../../../server/data';

export async function generateMetadata() {
  return { title: (await getTranslations('venues'))('title') };
}

export default async function VenuesPage() {
  const t = await getTranslations('venues');
  const { items } = unwrap(await listVenues(), '/venues');
  return (
    <>
      <h1 className="mb-4 mt-0 font-display text-4xl font-semibold">{t('title')}</h1>
      <p className="mb-4 mt-0">
        <Link href="/venues/new">{t('new')}</Link>
      </p>
      {items.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">
          {items.map((venue) => (
            <li key={venue.id}>
              <Card>
                <h2 className="m-0 text-lg font-medium">
                  <Link href={`/venues/${venue.id}`} data-card-link className="text-text">
                    {venue.name}
                  </Link>
                </h2>
                <p className="mb-0 mt-1 flex flex-wrap items-center gap-3 text-muted">
                  {venue.category}
                  <VenueStatusBadge status={venue.status} archived={Boolean(venue.archivedAt)} />
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
