import type { VenueStatus } from '@reservo/contracts';
import { getTranslations } from 'next-intl/server';
import { Badge } from './solune';

const tones = {
  pending: 'warning',
  active: 'success',
  rejected: 'danger',
  suspended: 'neutral',
} as const;

export async function VenueStatusBadge({
  status,
  archived,
}: {
  status: VenueStatus;
  archived: boolean;
}) {
  const t = await getTranslations('status');
  return (
    <>
      <Badge tone={tones[status]}>{t(status)}</Badge>
      {archived && <Badge tone="neutral">{t('archived')}</Badge>}
    </>
  );
}
