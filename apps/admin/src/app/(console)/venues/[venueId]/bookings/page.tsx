import { unwrap } from '@reservo/web-session/server';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { z } from 'zod';
import { CancelDialog, CancellationResult } from '../../../../../components/cancel-bookings';
import { Badge } from '../../../../../components/solune';
import { formatDateIn, formatMoney, formatTime } from '../../../../../lib/format';
import { getVenue, listVenueBookings } from '../../../../../server/data';

export async function generateMetadata() {
  return { title: (await getTranslations('bookings'))('title') };
}

const tones = {
  held: 'warning',
  confirmed: 'success',
  cancelled: 'neutral',
  expired: 'danger',
} as const;

export default async function VenueBookingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ venueId: string }>;
  searchParams: Promise<{ cursor?: string }>;
}) {
  const t = await getTranslations('bookings');
  const { venueId } = await params;
  if (!z.guid().safeParse(venueId).success) notFound();
  const query = await searchParams;
  const cursor = typeof query.cursor === 'string' ? query.cursor : undefined;
  const path = `/venues/${venueId}/bookings`;
  const venue = unwrap(await getVenue(venueId), path);
  // The gateway refuses a moderator, which answers the page with 403.
  const { items, nextCursor } = unwrap(await listVenueBookings(venueId, cursor), path);

  const services = new Map(venue.services.map((s) => [s.id, s.name]));
  const courts = new Map(venue.resources.map((r) => [r.id, r.name]));

  return (
    <CancellationResult>
      <p className="mb-2 mt-0">
        <Link href={`/venues/${venueId}`}>{t('back')}</Link>
      </p>
      <h1 className="mb-2 mt-0 font-display text-4xl font-semibold">
        {t('heading', { venue: venue.name })}
      </h1>
      <p className="mb-4 mt-0 text-muted">{t('timeZone', { zone: venue.timeZone })}</p>
      {(items.length > 0 || cursor) && (
        <div className="mb-4">
          <CancelDialog
            venueId={venueId}
            label={t('cancelAll')}
            title={t('cancelAllTitle', { venue: venue.name })}
            body={t('cancelAllBody', { venue: venue.name })}
            warning={venue.status === 'active' ? t('activeWarning') : undefined}
            confirm={t('cancelAllConfirm')}
          />
        </div>
      )}
      {items.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <caption className="mb-2 text-left text-muted">{t('caption')}</caption>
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
              {items.map((booking) => {
                const day = formatDateIn(booking.startsAt, venue.timeZone);
                const time = `${formatTime(booking.startsAt, venue.timeZone)}–${formatTime(booking.endsAt, venue.timeZone)}`;
                const service = services.get(booking.serviceId) ?? t('unknown');
                const court = courts.get(booking.resourceId) ?? t('unknown');
                const summary = `${service}, ${court}, ${day}, ${time}`;
                return (
                  <tr key={booking.id} className="border-b border-border">
                    <td className="px-3 py-2">{day}</td>
                    <td className="px-3 py-2">{time}</td>
                    <td className="px-3 py-2">{service}</td>
                    <td className="px-3 py-2">{court}</td>
                    <td className="px-3 py-2">{formatMoney(booking.price, booking.currency)}</td>
                    <td className="px-3 py-2">
                      <Badge tone={tones[booking.status]}>{t(`statuses.${booking.status}`)}</Badge>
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
                      {(booking.status === 'held' || booking.status === 'confirmed') && (
                        <CancelDialog
                          venueId={venueId}
                          bookingId={booking.id}
                          label={t('cancel')}
                          ariaLabel={t('cancelLabel', { booking: summary })}
                          title={t('cancelTitle')}
                          body={t('cancelBody', { booking: summary })}
                          confirm={t('cancelConfirm')}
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
      <p className="mt-6 flex gap-4">
        {cursor && <Link href={path}>{t('first')}</Link>}
        {nextCursor && (
          <Link href={`${path}?${new URLSearchParams({ cursor: nextCursor })}`}>{t('next')}</Link>
        )}
      </p>
    </CancellationResult>
  );
}
