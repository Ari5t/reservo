import { getTranslations } from 'next-intl/server';
import { CancelBooking, CancellationResult } from '../../../../../components/cancel-booking';
import { DateControl } from '../../../../../components/date-control';
import { EmptyState, Link, Table } from '../../../../../components/solune';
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

  const rows = bookings.map((booking) => {
    const day = formatDate(booking.startsAt, venue.timeZone);
    const time = `${formatTime(booking.startsAt, venue.timeZone)}–${formatTime(booking.endsAt, venue.timeZone)}`;
    const service = services.get(booking.serviceId) ?? t('unknown');
    const court = courts.get(booking.resourceId) ?? t('unknown');
    const cancellable =
      (booking.status === 'held' || booking.status === 'confirmed') && booking.startsAt > now;
    return {
      key: booking.id,
      cells: {
        date: <span className="whitespace-nowrap">{day}</span>,
        time: <span className="whitespace-nowrap">{time}</span>,
        service: <span className="whitespace-nowrap">{service}</span>,
        court: <span className="whitespace-nowrap">{court}</span>,
        price: formatMoney(booking.price, booking.currency),
        status: (
          <>
            <StatusBadge status={booking.status} />
            {booking.cancelledBy && (
              <span className="mt-1 block text-muted">
                {t('cancelledBy', { by: booking.cancelledBy })}
                {booking.cancelReason && <span className="block">{booking.cancelReason}</span>}
              </span>
            )}
          </>
        ),
        actions: cancellable && (
          <CancelBooking
            venueId={venueId}
            bookingId={booking.id}
            summary={`${service}, ${court}, ${day}, ${time}`}
          />
        ),
      },
    };
  });

  return (
    <CancellationResult>
      <p className="mb-4 mt-0 text-muted">{t('timeZone', { zone: venue.timeZone })}</p>
      <div className="mb-4 max-w-xs">
        <DateControl path={path} date={date} label={t('from')} />
      </div>
      <Table
        caption={t('caption', { venue: venue.name, date: dateText })}
        columns={[
          { key: 'date', header: t('date'), isRowHeader: true },
          { key: 'time', header: t('time') },
          { key: 'service', header: t('service') },
          { key: 'court', header: t('court') },
          { key: 'price', header: t('price'), align: 'end' },
          { key: 'status', header: t('status') },
          { key: 'actions', header: t('actions'), isHeaderHidden: true, align: 'end' },
        ]}
        rows={rows}
        empty={<EmptyState title={t('empty', { date: dateText })} />}
      />
      {nextCursor && (
        <div className="mt-4">
          <Link
            href={withParams(path, { date, cursors: [...cursors, nextCursor] })}
            routerOptions={{ scroll: false }}
            appearance="button"
          >
            {t('loadMore')}
          </Link>
        </div>
      )}
    </CancellationResult>
  );
}
