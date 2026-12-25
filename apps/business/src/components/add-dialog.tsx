'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button, Dialog } from './solune';

/** The "Add" button beside a list. The form lives in the dialog, so closing drops what was typed. */
export function AddDialog({
  label,
  title,
  children,
}: {
  label: string;
  title: string;
  children: (close: () => void) => ReactNode;
}) {
  return (
    <Dialog title={title} trigger={<Button>{label}</Button>}>
      {children}
    </Dialog>
  );
}

/** The buttons at the end of a dialog's form. */
export function DialogActions({
  close,
  submit,
  pending,
}: {
  close: () => void;
  submit: string;
  pending: boolean;
}) {
  const t = useTranslations('common');
  return (
    <div className="flex justify-end gap-2">
      <Button variant="secondary" onPress={close}>
        {t('cancel')}
      </Button>
      <Button type="submit" isPending={pending}>
        {submit}
      </Button>
    </div>
  );
}
