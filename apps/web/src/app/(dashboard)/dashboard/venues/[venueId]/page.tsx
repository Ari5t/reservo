import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { DateControl } from '../../../../../components/date-control';
import { StatusBadge } from '../../../../../components/status-badge';
import { parseCursors, withParams } from '../../../../../lib/cursors';
import { resolveFromDate, startOfLocalDay } from '../../../../../lib/dates';
import { formatDate, formatMoney, formatTime } from '../../../../../lib/format';
import { getOwnerVenue, listVenueBookings } from '../../../../../server/data';
import { unwrap } from '../../../../../server/unwrap';

type Params = { venueId: string };
type Query = { date?: string; cursors?: string };

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const outcome = await getOwnerVenue((await params).venueId);
  return outcome.kind === 'ok' ? { title: outcome.data.name } : {};
}

export default async function VenueBookingsPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Query>;
}) {
  const t = await getTranslations('venueBookings');
  const { venueId } = await params;
  const query = await searchParams;
  const path = `/dashboard/venues/${venueId}`;
  const cursors = parseCursors(query.cursors);

  const venue = unwrap(await getOwnerVenue(venueId), path);
  const date = resolveFromDate(query.date, venue.timeZone);
  const from = startOfLocalDay(date, venue.timeZone);
  const pages = await Promise.all(
    [undefined, ...cursors].map((cursor) => listVenueBookings(venueId, from, cursor)),
  );
  const loaded = pages.map((p) => unwrap(p, path));
  const bookings = loaded.flatMap((p) => p.items);
  const nextCursor = loaded.at(-1)?.nextCursor ?? null;

  // Archived services and courts are included, so old bookings still show their names.
  const services = new Map(venue.services.map((s) => [s.id, s.name]));
  const courts = new Map(venue.resources.map((r) => [r.id, r.name]));
  const dateText = formatDate(from, venue.timeZone);

  return (
    <>
      <p className="mb-2 mt-0">
        <Link href="/dashboard">{t('back')}</Link>
      </p>
      <h1 className="mb-1 mt-0 font-display text-4xl font-semibold">{venue.name}</h1>
      <p className="mb-6 mt-0 text-muted">{t('timeZone', { zone: venue.timeZone })}</p>
      <div className="mb-6">
        <DateControl path={path} date={date} label={t('from')} />
      </div>
      {bookings.length === 0 ? (
        <p>{t('empty', { date: dateText })}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <caption className="mb-2 text-left font-medium">
              {t('caption', { venue: venue.name, date: dateText })}
            </caption>
            <thead>
              <tr className="border-b border-border text-sm text-muted">
                {(['date', 'time', 'service', 'court', 'price', 'status'] as const).map((key) => (
                  <th key={key} scope="col" className="px-3 py-2">
                    {t(key)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bookings.map((booking) => (
                <tr key={booking.id} className="border-b border-border">
                  <td className="px-3 py-2">{formatDate(booking.startsAt, venue.timeZone)}</td>
                  <td className="px-3 py-2">
                    {formatTime(booking.startsAt, venue.timeZone)}–
                    {formatTime(booking.endsAt, venue.timeZone)}
                  </td>
                  <td className="px-3 py-2">{services.get(booking.serviceId) ?? t('unknown')}</td>
                  <td className="px-3 py-2">{courts.get(booking.resourceId) ?? t('unknown')}</td>
                  <td className="px-3 py-2">{formatMoney(booking.price, booking.currency)}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={booking.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {nextCursor && (
        <p className="mt-6">
          <Link
            href={withParams(path, { date, cursors: [...cursors, nextCursor] })}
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
