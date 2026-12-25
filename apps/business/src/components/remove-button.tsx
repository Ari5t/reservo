'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import type { FormState } from '../server/refusal';
import { FormError } from './messages';
import { Button } from './solune';

/** Removes one item of a list. The item goes, so the focus moves to the list's heading. */
export function RemoveButton({
  action,
  label,
  focusId,
}: {
  action: () => Promise<FormState>;
  label: string;
  focusId: string;
}) {
  const t = useTranslations('common');
  const [state, formAction, pending] = useActionState<FormState>(() => action(), {});
  return (
    <form
      action={formAction}
      onSubmit={() => document.getElementById(focusId)?.focus()}
      className="inline-flex items-center justify-end gap-3"
    >
      <FormError error={state.error} />
      <Button type="submit" variant="secondary" size="sm" aria-label={label} isPending={pending}>
        {t('remove')}
      </Button>
    </form>
  );
}
