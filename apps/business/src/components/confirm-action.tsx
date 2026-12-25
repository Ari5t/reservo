'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import type { FormState } from '../server/refusal';
import { FormError } from './messages';
import { Button, Dialog } from './solune';

interface ConfirmActionProps {
  /** A server action with its ids already bound. */
  action: () => Promise<FormState>;
  label: string;
  /** Says what the button acts on, when a page has several with the same text. */
  ariaLabel?: string;
  title: string;
  body: string;
  confirm: string;
  /** `sm` in a table row. */
  size?: 'sm' | 'md';
}

/** A button that asks before it archives something. */
export function ConfirmAction({
  action,
  label,
  ariaLabel,
  title,
  body,
  confirm,
  size = 'md',
}: ConfirmActionProps) {
  const t = useTranslations('common');
  const [state, formAction, pending] = useActionState<FormState>(() => action(), {});
  return (
    <Dialog
      title={title}
      trigger={
        <Button variant="secondary" size={size} {...(ariaLabel && { 'aria-label': ariaLabel })}>
          {label}
        </Button>
      }
    >
      {(close) => (
        <form action={formAction} className="flex flex-col gap-4">
          <p className="m-0">{body}</p>
          <FormError error={state.error} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onPress={close}>
              {t('cancel')}
            </Button>
            <Button type="submit" variant="danger" isPending={pending}>
              {confirm}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
