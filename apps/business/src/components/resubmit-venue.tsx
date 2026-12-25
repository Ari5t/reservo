'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import type { FormState } from '../server/refusal';
import { resubmitVenueAction } from '../server/venue-actions';
import { FormError } from './messages';
import { Button } from './solune';

/**
 * Always rendered, also when there is nothing to resubmit: it holds the answer that says the status
 * changed, after the page has been read again.
 */
export function ResubmitVenue({ venueId, offered }: { venueId: string; offered: boolean }) {
  const t = useTranslations('venue');
  const [state, formAction, pending] = useActionState<FormState>(
    () => resubmitVenueAction(venueId),
    {},
  );
  return (
    <form action={formAction} className="flex flex-col items-start gap-3 empty:hidden">
      <FormError error={state.error} />
      {offered && (
        <Button type="submit" isPending={pending}>
          {t('resubmit')}
        </Button>
      )}
    </form>
  );
}
