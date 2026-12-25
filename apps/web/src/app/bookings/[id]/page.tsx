import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Card } from '../../../components/solune';
import { BookingSummary } from '../../../components/booking-summary';
import { Poller } from '../../../components/poller';
import { WidgetReturn } from '../../../components/widget-return';
import { getBooking } from '../../../server/data';
import { unwrap } from '@reservo/web-session/server';
import { venueOf } from '../../../server/venue-lookup';

// The expiry worker needs a moment after the hold ends before the status changes.
const GRACE_MS = 30_000;

export async function generateMetadata() {
  return { title: (await getTranslations('booking'))('title') };
}

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getTranslations('booking');
  const { id } = await params;
  const booking = unwrap(await getBooking(id), `/bookings/${id}`);
  const venue = await venueOf(booking.venueId);
  const waiting = booking.status === 'held' && booking.holdExpiresAt;

  return (
    <>
      <h1 className="mb-4 mt-0 font-display text-4xl font-semibold">{t('title')}</h1>
      <Card>
        <BookingSummary booking={booking} venue={venue} />
      </Card>
      {booking.status === 'confirmed' && (
        <WidgetReturn venueId={booking.venueId} bookingId={booking.id} />
      )}
      {waiting && (
        <div className="mt-6" role="status">
          <p className="mt-0">{t('waiting')}</p>
          <Link href={`/bookings/${id}/pay`}>{t('completePayment')}</Link>
          <Poller everyMs={3000} stopAt={Date.parse(booking.holdExpiresAt!) + GRACE_MS} />
        </div>
      )}
      <p className="mt-6">
        <Link href="/bookings">{t('allBookings')}</Link>
      </p>
    </>
  );
}
