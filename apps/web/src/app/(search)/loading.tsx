import { getTranslations } from 'next-intl/server';
import { Skeleton } from '../../components/solune';

export default async function SearchLoading() {
  const t = await getTranslations('search');
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{t('loading')}</span>
      <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex flex-col gap-2">
            <Skeleton height="1.5rem" width="60%" />
            <Skeleton />
          </li>
        ))}
      </ul>
    </div>
  );
}
