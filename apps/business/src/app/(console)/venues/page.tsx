import { unwrap } from '@reservo/web-session/server';
import NextLink from 'next/link';
import { getTranslations } from 'next-intl/server';
import { CategoryName } from '../../../components/category-name';
import { PageHeader } from '../../../components/page-header';
import { Card, EmptyState, Link } from '../../../components/solune';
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
      <PageHeader
        title={t('title')}
        action={
          <Link href="/venues/new" appearance="button">
            {t('new')}
          </Link>
        }
      />
      {items.length === 0 ? (
        <EmptyState title={t('empty')} />
      ) : (
        <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">
          {items.map((venue) => (
            <li key={venue.id}>
              <Card>
                <h2 className="m-0 text-lg font-medium">
                  <NextLink href={`/venues/${venue.id}`} data-card-link className="text-text">
                    {venue.name}
                  </NextLink>
                </h2>
                <p className="mb-0 mt-1 flex flex-wrap items-center gap-3 text-muted">
                  <CategoryName category={venue.category} />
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
