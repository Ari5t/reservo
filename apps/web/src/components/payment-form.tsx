'use client';

import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import { useTranslations } from 'next-intl';
import { useMemo, useState, type FormEvent } from 'react';
import { Button } from './solune';

function PayButton({ bookingId }: { bookingId: string }) {
  const t = useTranslations('pay');
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true);
    setError(undefined);
    const result = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: `${window.location.origin}/bookings/${bookingId}` },
    });
    // Reached only when Stripe did not redirect: the payment needs another try.
    setError(result.error.message ?? t('failed'));
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <PaymentElement />
      {error && (
        <p role="alert" className="m-0 text-danger">
          {error}
        </p>
      )}
      <div>
        <Button type="submit" size="lg" isDisabled={!stripe || !elements} isPending={busy}>
          {t('pay')}
        </Button>
      </div>
    </form>
  );
}

export function PaymentForm(props: {
  publishableKey: string;
  clientSecret: string;
  bookingId: string;
}) {
  const t = useTranslations('pay');
  const [loadError, setLoadError] = useState(false);
  const stripe = useMemo<Promise<Stripe | null>>(
    () =>
      loadStripe(props.publishableKey).catch(() => {
        setLoadError(true);
        return null;
      }),
    [props.publishableKey],
  );

  return (
    <section aria-label={t('payment')} data-testid="payment-element">
      {loadError && (
        <p role="alert" className="text-danger">
          {t('stripeUnavailable')}
        </p>
      )}
      <Elements stripe={stripe} options={{ clientSecret: props.clientSecret }}>
        <PayButton bookingId={props.bookingId} />
      </Elements>
    </section>
  );
}
