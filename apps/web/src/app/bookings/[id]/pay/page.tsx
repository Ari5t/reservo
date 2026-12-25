import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { BookingSummary } from '../../../../components/booking-summary';
import { HoldCountdown } from '../../../../components/hold-countdown';
import { Card } from '../../../../components/solune';
import { PaymentForm } from '../../../../components/payment-form';
import { PaymentPending } from '../../../../components/payment-pending';
import { WidgetHold } from '../../../../components/widget-hold';
import { getConfig } from '../../../../config';
import { getBooking, getPayment } from '../../../../server/data';
import { unwrap } from '@reservo/web-session/server';
import { venueOf } from '../../../../server/venue-lookup';

export async function generateMetadata() {
  return { title: (await getTranslations('pay'))('title') };
}

export default async function PayPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getTranslations('pay');
  const { id } = await params;
  const path = `/bookings/${id}/pay`;
  const booking = unwrap(await getBooking(id), path);
  if (booking.status !== 'held' || !booking.holdExpiresAt) redirect(`/bookings/${id}`);

  const [venue, payment] = await Promise.all([venueOf(booking.venueId), getPayment(id)]);
  // 404 until Payments has consumed `booking.held`; anything else unexpected is an error.
  const pending = payment.kind === 'not-found' ? undefined : unwrap(payment, path);
  if (pending && pending.status !== 'pending') redirect(`/bookings/${id}`);

  return (
    <>
      <WidgetHold venueId={booking.venueId} bookingId={id} />
      <h1 className="mb-4 mt-0 font-display text-4xl font-semibold">{t('title')}</h1>
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Card>
          <div className="flex flex-col gap-4">
            <BookingSummary booking={booking} venue={venue} />
            <HoldCountdown expiresAt={booking.holdExpiresAt} />
          </div>
        </Card>
        <Card>
          {pending?.clientSecret ? (
            <PaymentForm
              publishableKey={getConfig().stripePublishableKey}
              clientSecret={pending.clientSecret}
              bookingId={id}
            />
          ) : (
            <PaymentPending holdExpiresAt={booking.holdExpiresAt} />
          )}
        </Card>
      </div>
    </>
  );
}
