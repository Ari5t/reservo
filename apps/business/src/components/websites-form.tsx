'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { toOrigins } from '../lib/origins';
import { saveWebsitesAction } from '../server/widget-actions';
import { FormError, Saved } from './messages';
import { Alert, Button, TextArea } from './solune';
import { useForm } from './use-form';

export function WebsitesForm({ venueId, origins }: { venueId: string; origins: string[] }) {
  const t = useTranslations('widget');
  const errorId = useId();
  // `clear`: after a save the field shows the saved list, not what was typed.
  const form = useForm((data) => saveWebsitesAction(venueId, data), { clear: true });
  const typed = form.value('websites', origins.join('\n'));
  const refused = form.invalid('websites') ? toOrigins(typed) : undefined;
  const error =
    refused && 'badLine' in refused
      ? t('badLine', { line: refused.badLine })
      : refused && 'tooMany' in refused
        ? t('tooMany', { max: refused.tooMany })
        : undefined;

  return (
    <form action={form.formAction} className="flex max-w-lg flex-col gap-3" noValidate>
      <FormError error={form.error} />
      <TextArea
        key={form.n}
        label={t('websitesLabel')}
        name="websites"
        rows={4}
        defaultValue={typed}
        description={t('websitesHelp')}
        isInvalid={Boolean(error)}
        {...(error && { 'aria-describedby': errorId })}
      />
      {error && (
        <div id={errorId}>
          <Alert tone="danger">{error}</Alert>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" isPending={form.pending}>
          {t('save')}
        </Button>
        <Saved when={form.saved} />
      </div>
    </form>
  );
}
