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
      {(close) => (
        // The kit's dialog does not scroll; a tall form must, or a short screen hides its buttons.
        // The padding keeps the focus rings from being clipped.
        <div className="-m-1 max-h-[calc(100dvh-9rem)] overflow-y-auto p-1">{children(close)}</div>
      )}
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
