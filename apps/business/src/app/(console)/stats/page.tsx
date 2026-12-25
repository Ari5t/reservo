import { unwrap } from '@reservo/web-session/server';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { formatMoney } from '../../../lib/money';
import { getStats } from '../../../server/data';

export async function generateMetadata() {
  return { title: (await getTranslations('stats'))('title') };
}

const periods = ['7', '30', '90'] as const;

export default async function StatsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const t = await getTranslations('stats');
  const query = await searchParams;
  const days = periods.find((p) => p === query.days) ?? '30';
  const { venues } = unwrap(await getStats(days), `/stats?days=${days}`);

  return (
    <>
      <h1 className="mb-4 mt-0 font-display text-4xl font-semibold">{t('title')}</h1>
      <nav aria-label={t('period')} className="mb-4">
        <ul className="m-0 flex list-none flex-wrap gap-4 p-0">
          {periods.map((p) => (
            <li key={p}>
              <Link
                href={`/stats?days=${p}`}
                aria-current={p === days ? 'page' : undefined}
                className={p === days ? 'font-semibold' : ''}
              >
                {t('days', { days: p })}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {venues.length === 0 ? (
        <>
          <p>{t('empty')}</p>
          <p>
            <Link href="/venues/new">{t('new')}</Link>
          </p>
        </>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <caption className="mb-2 text-left text-muted">{t('caption', { days })}</caption>
            <thead>
              <tr className="border-b border-border text-sm text-muted">
                {(['venue', 'confirmed', 'cancelled', 'revenue'] as const).map((key) => (
                  <th key={key} scope="col" className="px-3 py-2">
                    {t(key)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {venues.map((venue) => (
                <tr key={venue.id} className="border-b border-border">
                  <th scope="row" className="px-3 py-2 font-normal">
                    {venue.name}
                  </th>
                  <td className="px-3 py-2">{venue.confirmed}</td>
                  <td className="px-3 py-2">{venue.cancelled}</td>
                  <td className="px-3 py-2">
                    {venue.revenue.length === 0
                      ? t('noRevenue')
                      : venue.revenue
                          .map(({ currency, amount }) => formatMoney(amount, currency))
                          .join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
