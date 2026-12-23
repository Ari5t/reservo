import { getTranslations } from 'next-intl/server';
import type { Booking } from '../server/data';

/** Who cancelled and why, when it was not the client; the reason is plain text. */
export async function CancelledNote({ booking }: { booking: Booking }) {
  const { cancelledBy, cancelReason } = booking;
  if (!cancelledBy || cancelledBy === 'client') return null;
  const t = await getTranslations('cancelled');
  return (
    <p className="m-0 text-sm text-muted">
      {t(cancelledBy)} {cancelReason && <span>{t('reason', { reason: cancelReason })} </span>}
      {t('refund')}
    </p>
  );
}
