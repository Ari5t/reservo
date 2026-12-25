import { getTranslations } from 'next-intl/server';
import { formatMoney, formatPeriod } from '../lib/format';
import type { Booking, Venue } from '../server/data';
import { CancelledNote } from './cancelled-note';
import { StatusBadge } from './status-badge';

/** Venue, service, time and price of a booking; names fall back when the venue is gone. */
export async function BookingSummary({
  booking,
  venue,
}: {
  booking: Booking;
  venue: Venue | null;
}) {
  const t = await getTranslations('booking');
  const service = venue?.services.find((s) => s.id === booking.serviceId);
  const court = venue?.resources.find((r) => r.id === booking.resourceId);
  const timeZone = venue?.timeZone ?? 'UTC';
  return (
    <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2">
      <dt className="text-muted">{t('venue')}</dt>
      <dd className="m-0">{venue?.name ?? t('venueUnavailable')}</dd>
      <dt className="text-muted">{t('service')}</dt>
      <dd className="m-0">
        {[service?.name, court?.name].filter(Boolean).join(', ') || t('serviceUnavailable')}
      </dd>
      <dt className="text-muted">{t('when')}</dt>
      <dd className="m-0">{formatPeriod(booking.startsAt, booking.endsAt, timeZone)}</dd>
      <dt className="text-muted">{t('price')}</dt>
      <dd className="m-0">{formatMoney(booking.price, booking.currency)}</dd>
      <dt className="text-muted">{t('status')}</dt>
      <dd className="m-0">
        <StatusBadge status={booking.status} />
        <CancelledNote booking={booking} />
      </dd>
    </dl>
  );
}
