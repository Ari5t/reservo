import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { CancelBooking, CancellationResult } from '../../../../../components/cancel-booking';
import { DateControl } from '../../../../../components/date-control';
import { StatusBadge } from '../../../../../components/status-badge';
import { parseCursors, withParams } from '../../../../../lib/cursors';
import { resolveFromDate, startOfLocalDay } from '../../../../../lib/dates';
import { formatDate, formatTime } from '../../../../../lib/format';
import { formatMoney } from '../../../../../lib/money';
import { listVenueBookings, venueOf } from '../../../../../server/data';
import { unwrap } from '@reservo/web-session/server';

type Params = { venueId: string };
type Query = { date?: string; cursors?: string };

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
  const path = `/venues/${venueId}/bookings`;
  const cursors = parseCursors(query.cursors);

  const venue = await venueOf(venueId, path);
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
  const now = new Date().toISOString();

  return (
    <CancellationResult>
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
                <th scope="col" className="px-3 py-2">
                  <span className="sr-only">{t('actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((booking) => {
                const day = formatDate(booking.startsAt, venue.timeZone);
                const time = `${formatTime(booking.startsAt, venue.timeZone)}–${formatTime(booking.endsAt, venue.timeZone)}`;
                const service = services.get(booking.serviceId) ?? t('unknown');
                const court = courts.get(booking.resourceId) ?? t('unknown');
                const cancellable =
                  (booking.status === 'held' || booking.status === 'confirmed') &&
                  booking.startsAt > now;
                return (
                  <tr key={booking.id} className="border-b border-border">
                    <td className="px-3 py-2">{day}</td>
                    <td className="px-3 py-2">{time}</td>
                    <td className="px-3 py-2">{service}</td>
                    <td className="px-3 py-2">{court}</td>
                    <td className="px-3 py-2">{formatMoney(booking.price, booking.currency)}</td>
                    <td className="px-3 py-2">
                      <StatusBadge status={booking.status} />
                      {booking.cancelledBy && (
                        <span className="mt-1 block text-sm text-muted">
                          {t('cancelledBy', { by: booking.cancelledBy })}
                          {booking.cancelReason && (
                            <span className="block">{booking.cancelReason}</span>
                          )}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {cancellable && (
                        <CancelBooking
                          venueId={venueId}
                          bookingId={booking.id}
                          summary={`${service}, ${court}, ${day}, ${time}`}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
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
    </CancellationResult>
  );
}
