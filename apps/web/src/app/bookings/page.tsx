import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { CancelBooking } from '../../components/cancel-booking';
import { CancelledNote } from '../../components/cancelled-note';
import { Card } from '../../components/solune';
import { StatusBadge } from '../../components/status-badge';
import { parseCursors, withParams } from '../../lib/cursors';
import { formatMoney, formatPeriod } from '../../lib/format';
import { listBookings, type Booking } from '../../server/data';
import { unwrap } from '@reservo/web-session/server';
import { venueOf } from '../../server/venue-lookup';

export async function generateMetadata() {
  return { title: (await getTranslations('bookings'))('title') };
}

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ cursors?: string }>;
}) {
  const t = await getTranslations('bookings');
  const cursors = parseCursors((await searchParams).cursors);

  const pages = await Promise.all([undefined, ...cursors].map((c) => listBookings(c)));
  const loaded = pages.map((p) => unwrap(p, '/bookings'));
  const bookings: Booking[] = loaded.flatMap((p) => p.items);
  const nextCursor = loaded.at(-1)?.nextCursor ?? null;

  // One lookup per distinct venue; the gateway caches them for 30 s.
  const venueIds = [...new Set(bookings.map((b) => b.venueId))];
  const venues = new Map(
    await Promise.all(venueIds.map(async (id) => [id, await venueOf(id)] as const)),
  );

  return (
    <>
      <h1 className="mb-4 mt-0 font-display text-4xl font-semibold">{t('title')}</h1>
      {bookings.length === 0 ? (
        <p>
          {t('empty')} <Link href="/">{t('findCourt')}</Link>
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {bookings.map((booking) => {
            const venue = venues.get(booking.venueId) ?? null;
            const service = venue?.services.find((s) => s.id === booking.serviceId);
            return (
              <li key={booking.id}>
                <Card>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="m-0 text-lg font-medium">
                        <Link href={`/bookings/${booking.id}`} data-card-link className="text-text">
                          {venue?.name ?? t('venueUnavailable')}
                        </Link>
                      </h2>
                      {service && <p className="m-0">{service.name}</p>}
                      <p className="m-0 text-muted">
                        {formatPeriod(booking.startsAt, booking.endsAt, venue?.timeZone ?? 'UTC')}
                        {' · '}
                        <span className="font-display text-lg font-semibold">
                          {formatMoney(booking.price, booking.currency)}
                        </span>
                      </p>
                      <CancelledNote booking={booking} />
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status={booking.status} />
                      {(booking.status === 'held' || booking.status === 'confirmed') && (
                        <CancelBooking bookingId={booking.id} />
                      )}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      {nextCursor && (
        <p className="mt-6">
          <Link
            href={withParams('/bookings', { cursors: [...cursors, nextCursor] })}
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
