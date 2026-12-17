import { getTranslations } from 'next-intl/server';
import { Poller } from './poller';

/** Payments has not consumed `booking.held` yet; the page re-renders until it has, or the hold ends. */
export async function PaymentPending({ holdExpiresAt }: { holdExpiresAt: string }) {
  const t = await getTranslations('pay');
  return (
    <div role="status">
      <p className="m-0">{t('preparing')}</p>
      <Poller everyMs={2000} stopAt={Date.parse(holdExpiresAt)} />
    </div>
  );
}
