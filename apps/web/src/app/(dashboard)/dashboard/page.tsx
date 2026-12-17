import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Badge, Card } from '../../../components/solune';
import { listOwnerVenues } from '../../../server/data';
import { unwrap } from '../../../server/unwrap';

export async function generateMetadata() {
  return { title: (await getTranslations('dashboard'))('title') };
}

export default async function DashboardPage() {
  const t = await getTranslations('dashboard');
  const { items: venues } = unwrap(await listOwnerVenues(), '/dashboard');

  return (
    <>
      <h1 className="mb-4 mt-0 text-2xl font-bold">{t('title')}</h1>
      <h2 className="mb-3 mt-0 text-lg">{t('venues')}</h2>
      {venues.length === 0 ? (
        <p>{t('noVenues')}</p>
      ) : (
        <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">
          {venues.map((venue) => (
            <li key={venue.id}>
              <Card>
                <h3 className="m-0 text-lg">
                  <Link href={`/dashboard/venues/${venue.id}`}>{venue.name}</Link>
                </h3>
                <p className="mb-0 mt-1 flex items-center gap-3 text-muted">
                  {venue.category}
                  {venue.archivedAt && <Badge tone="neutral">{t('archived')}</Badge>}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
