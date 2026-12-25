import { unwrap } from '@reservo/web-session/server';
import { getTranslations } from 'next-intl/server';
import { PageHeader } from '../../../components/page-header';
import { EmptyState, Link, NavTabs, Stat, Table } from '../../../components/solune';
import { formatMoney } from '../../../lib/money';
import { totals } from '../../../lib/stats';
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
  const all = totals(venues);
  const money = (revenue: { currency: string; amount: number }[]) =>
    revenue.map(({ currency, amount }) => formatMoney(amount, currency));

  return (
    <>
      <PageHeader title={t('title')} />
      <div className="mb-6">
        <NavTabs
          aria-label={t('period')}
          items={periods.map((p) => ({
            href: `/stats?days=${p}`,
            label: t('days', { days: p }),
            isCurrent: p === days,
          }))}
        />
      </div>
      {venues.length > 0 && (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <Stat label={t('confirmed')} value={all.confirmed} />
          <Stat label={t('cancelled')} value={all.cancelled} />
          <Stat
            label={t('revenue')}
            value={
              all.revenue.length === 0
                ? t('noRevenue')
                : money(all.revenue).map((amount) => (
                    <span key={amount} className="block">
                      {amount}
                    </span>
                  ))
            }
          />
        </div>
      )}
      <Table
        caption={t('caption', { days })}
        columns={[
          { key: 'venue', header: t('venue'), isRowHeader: true },
          { key: 'confirmed', header: t('confirmed'), align: 'end' },
          { key: 'cancelled', header: t('cancelled'), align: 'end' },
          { key: 'revenue', header: t('revenue'), align: 'end' },
        ]}
        rows={venues.map((venue) => ({
          key: venue.id,
          cells: {
            venue: venue.name,
            confirmed: venue.confirmed,
            cancelled: venue.cancelled,
            revenue: money(venue.revenue).join(', ') || t('noRevenue'),
          },
        }))}
        empty={
          <EmptyState
            title={t('empty')}
            action={
              <Link href="/venues/new" appearance="button">
                {t('new')}
              </Link>
            }
          />
        }
      />
    </>
  );
}
