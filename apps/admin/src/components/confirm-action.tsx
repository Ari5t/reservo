'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import type { AccountState } from '../server/account-actions';
import { Button, Dialog } from './solune';

interface ConfirmActionProps {
  action: (previous: AccountState, data: FormData) => Promise<AccountState>;
  id: string;
  label: string;
  title: string;
  body: string;
  confirm: string;
}

/** A button that asks before it changes an account. */
export function ConfirmAction({ action, id, label, title, body, confirm }: ConfirmActionProps) {
  const t = useTranslations('confirm');
  const [state, formAction, pending] = useActionState<AccountState, FormData>(action, {});
  return (
    <Dialog title={title} trigger={<Button variant="secondary">{label}</Button>}>
      {(close) => (
        <form action={formAction} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={id} />
          <p className="m-0">{body}</p>
          {state.error && (
            <p role="alert" className="m-0 text-danger">
              {t(`errors.${state.error}`)}
            </p>
          )}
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
