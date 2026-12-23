import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { CategoryFilter } from '../../components/category-filter';
import { CourtCover } from '../../components/court-cover';
import { Card } from '../../components/solune';
import { parseCursors, withParams } from '../../lib/cursors';
import { listVenues, type VenueSummary } from '../../server/data';
import { unwrap } from '@reservo/web-session/server';

const CATEGORY = /^[a-z][a-z0-9-]{1,39}$/;

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; cursors?: string }>;
}) {
  const t = await getTranslations('search');
  const params = await searchParams;
  const category = params.category && CATEGORY.test(params.category) ? params.category : undefined;
  const cursors = parseCursors(params.cursors);

  // The pages so far: the first one, then one per cursor already followed.
  const pages = await Promise.all(
    [undefined, ...cursors].map((cursor) => listVenues({ category, cursor })),
  );
  const loaded = pages.map((p) => unwrap(p, '/'));
  const venues: VenueSummary[] = loaded.flatMap((p) => p.items);
  const nextCursor = loaded.at(-1)?.nextCursor ?? null;

  // The filter lists every category, so a filtered view needs the unfiltered first page too.
  const unfiltered = category ? unwrap(await listVenues({}), '/').items : venues;
  const categories = [
    ...new Set([...unfiltered.map((v) => v.category), ...(category ? [category] : [])]),
  ].sort();

  return (
    <>
      <h1 className="mb-4 mt-0 font-display text-5xl font-semibold">{t('title')}</h1>
      <div className="mb-6">
        <CategoryFilter categories={categories} {...(category && { selected: category })} />
      </div>
      {venues.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {venues.map((venue) => (
            <li key={venue.id}>
              <Card cover={<CourtCover category={venue.category} />}>
                <h2 className="m-0 text-lg font-medium">
                  <Link href={`/venues/${venue.id}`} data-card-link className="text-text">
                    {venue.name}
                  </Link>
                </h2>
                <p className="mb-0 mt-1 text-sm text-muted">
                  {[
                    typeof venue.attributes['city'] === 'string' && venue.attributes['city'],
                    venue.category,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {nextCursor && (
        <p className="mt-6">
          <Link
            href={withParams('/', { category, cursors: [...cursors, nextCursor] })}
            scroll={false}
            className="inline-block rounded-md border border-border-strong bg-surface px-4 py-2 font-medium text-text no-underline"
          >
            {t('loadMore')}
          </Link>
        </p>
      )}
    </>
  );
}
