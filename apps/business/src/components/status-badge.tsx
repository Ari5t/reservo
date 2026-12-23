import { getTranslations } from 'next-intl/server';
import type { Booking } from '../server/data';
import { Badge } from './solune';

const tones = {
  held: 'warning',
  confirmed: 'success',
  cancelled: 'neutral',
  expired: 'danger',
} as const;

export async function StatusBadge({ status }: { status: Booking['status'] }) {
  const t = await getTranslations('bookingStatus');
  return <Badge tone={tones[status]}>{t(status)}</Badge>;
}
