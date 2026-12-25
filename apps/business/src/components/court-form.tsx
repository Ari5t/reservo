'use client';

import { useTranslations } from 'next-intl';
import { addCourtAction, updateCourtAction } from '../server/court-actions';
import { AddDialog, DialogActions } from './add-dialog';
import { FormError } from './messages';
import { Button, Checkbox, Dialog, TextField, toastQueue } from './solune';
import { useForm } from './use-form';

interface Court {
  id: string;
  name: string;
  surface: string;
  indoor: boolean;
}

/** Adds a court, or edits `court`; either way inside a dialog that `close` closes. */
function CourtForm({
  venueId,
  court,
  close,
}: {
  venueId: string;
  court?: Court;
  close: () => void;
}) {
  const t = useTranslations('courts');
  const form = useForm(async (data) => {
    const answer = court
      ? await updateCourtAction(venueId, court.id, data)
      : await addCourtAction(venueId, data);
    if (!answer.error && !answer.fields) {
      close();
      toastQueue.add({ title: t(court ? 'saved' : 'added'), tone: 'success' });
    }
    return answer;
  });
  return (
    <form action={form.formAction} className="flex flex-col gap-4" noValidate>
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
      <DialogActions close={close} submit={t(court ? 'save' : 'add')} pending={form.pending} />
    </form>
  );
}

export function AddCourt({ venueId }: { venueId: string }) {
  const t = useTranslations('courts');
  return (
    <AddDialog label={t('add')} title={t('newTitle')}>
      {(close) => <CourtForm venueId={venueId} close={close} />}
    </AddDialog>
  );
}

export function EditCourt({ venueId, court }: { venueId: string; court: Court }) {
  const t = useTranslations('courts');
  return (
    <Dialog
      title={t('editTitle', { name: court.name })}
      trigger={
        <Button variant="secondary" size="sm" aria-label={t('editLabel', { name: court.name })}>
          {t('edit')}
        </Button>
      }
    >
      {(close) => <CourtForm venueId={venueId} court={court} close={close} />}
    </Dialog>
  );
}
