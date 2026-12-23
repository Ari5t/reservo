'use client';

import { useTranslations } from 'next-intl';
import { addCourtAction, updateCourtAction } from '../server/court-actions';
import { FormError, Saved } from './messages';
import { Button, Checkbox, Dialog, TextField } from './solune';
import { useForm } from './use-form';

interface Court {
  id: string;
  name: string;
  surface: string;
  indoor: boolean;
}

export function CourtForm({
  venueId,
  court,
  close,
}: {
  venueId: string;
  /** Present when editing, inside a dialog that `close` closes. */
  court?: Court;
  close?: () => void;
}) {
  const t = useTranslations('courts');
  const form = useForm(
    async (data) => {
      if (!court) return addCourtAction(venueId, data);
      const answer = await updateCourtAction(venueId, court.id, data);
      if (!answer.error && !answer.fields) close?.();
      return answer;
    },
    { clear: !court },
  );
  return (
    <form action={form.formAction} className="flex max-w-sm flex-col gap-4" noValidate>
      <input type="hidden" name="idempotencyKey" value={form.idempotencyKey} />
      <FormError error={form.error} />
      <TextField
        key={`name-${form.n}`}
        label={t('name')}
        name="name"
        defaultValue={form.value('name', court?.name)}
        isRequired
        isInvalid={form.invalid('name')}
        errorMessage={t('nameError')}
      />
      <TextField
        key={`surface-${form.n}`}
        label={t('surface')}
        name="surface"
        defaultValue={form.value('surface', court?.surface)}
      />
      <Checkbox
        key={`indoor-${form.n}`}
        name="indoor"
        defaultSelected={form.checked('indoor', court?.indoor)}
      >
        {t('indoor')}
      </Checkbox>
      {court ? (
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onPress={close!}>
            {t('cancel')}
          </Button>
          <Button type="submit" isPending={form.pending}>
            {t('save')}
          </Button>
        </div>
      ) : (
        <>
          <Button type="submit" isPending={form.pending}>
            {t('add')}
          </Button>
          <Saved when={form.saved} />
        </>
      )}
    </form>
  );
}

export function EditCourt({ venueId, court }: { venueId: string; court: Court }) {
  const t = useTranslations('courts');
  return (
    <Dialog
      title={t('editTitle', { name: court.name })}
      trigger={
        <Button variant="secondary" aria-label={t('editLabel', { name: court.name })}>
          {t('edit')}
        </Button>
      }
    >
      {(close) => <CourtForm venueId={venueId} court={court} close={close} />}
    </Dialog>
  );
}
