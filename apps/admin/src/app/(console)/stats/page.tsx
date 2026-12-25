import { bookingStatuses, venueStatuses } from '@reservo/contracts';
import { unwrap } from '@reservo/web-session/server';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Card } from '../../../components/solune';
import { formatMoney } from '../../../lib/format';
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
  const status = await getTranslations('status');
  const bookingStatus = await getTranslations('bookings.statuses');
  const query = await searchParams;
  const days = periods.find((p) => p === query.days) ?? '30';
  const { users, venues, bookings, payments } = unwrap(await getStats(days), `/stats?days=${days}`);

  const section = (id: 'users' | 'venues' | 'bookings' | 'payments', body: ReactNode | null) => (
    <section aria-labelledby={`stats-${id}`}>
      <Card>
        <h2 id={`stats-${id}`} className="m-0 text-lg font-medium">
          {t(id)}
        </h2>
        {body === null ? (
          <p className="mb-0">{t('unavailable')}</p>
        ) : (
          <>
            <p className="mb-3 mt-1 text-sm text-muted">{t(`${id}Note`, { days })}</p>
            {body}
          </>
        )}
      </Card>
    </section>
  );
  const list = (entries: [label: string, value: number][]) => (
    <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
      {entries.map(([label, value]) => (
        <div key={label} className="contents">
          <dt>{label}</dt>
          <dd className="m-0 text-right font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );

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
      <div className="grid gap-4 sm:grid-cols-2">
        {section(
          'users',
          users &&
            list(
              (['clients', 'owners', 'blocked', 'registered'] as const).map((key) => [
                t(key),
                users[key],
              ]),
            ),
        )}
        {section('venues', venues && list(venueStatuses.map((s) => [status(s), venues[s]])))}
        {section(
          'bookings',
          bookings && list(bookingStatuses.map((s) => [bookingStatus(s), bookings[s]])),
        )}
        {section(
          'payments',
          payments &&
            (payments.currencies.length === 0 ? (
              <p className="mb-0">{t('noPayments')}</p>
            ) : (
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-border text-sm text-muted">
                    {(['currency', 'paid', 'refunded'] as const).map((key) => (
                      <th key={key} scope="col" className="py-2">
                        {t(key)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {payments.currencies.map(({ currency, paid, refunded }) => (
                    <tr key={currency} className="border-b border-border">
                      <th scope="row" className="py-2">
                        {currency}
                      </th>
                      <td className="py-2">{formatMoney(paid, currency)}</td>
                      <td className="py-2">{formatMoney(refunded, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )),
        )}
      </div>
    </>
  );
}
