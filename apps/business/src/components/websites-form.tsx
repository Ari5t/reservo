'use client';

import { useTranslations } from 'next-intl';
import { toOrigins } from '../lib/origins';
import { saveWebsitesAction } from '../server/widget-actions';
import { FormError, Saved } from './messages';
import { Button } from './solune';
import { useForm } from './use-form';

export function WebsitesForm({ venueId, origins }: { venueId: string; origins: string[] }) {
  const t = useTranslations('widget');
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
    <form action={form.formAction} className="flex max-w-lg flex-col items-start gap-3" noValidate>
      <FormError error={form.error} />
      <label htmlFor="websites" className="text-sm font-medium">
        {t('websitesLabel')}
      </label>
      <textarea
        key={form.n}
        id="websites"
        name="websites"
        rows={4}
        spellCheck={false}
        defaultValue={typed}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'websites-help websites-error' : 'websites-help'}
        className="w-full rounded-md border border-border-strong bg-surface p-2 text-text"
      />
      <p id="websites-help" className="m-0 text-sm text-muted">
        {t('websitesHelp')}
      </p>
      {error && (
        <p id="websites-error" role="alert" className="m-0 text-danger">
          {error}
        </p>
      )}
      <Button type="submit" isPending={form.pending}>
        {t('save')}
      </Button>
      <Saved when={form.saved} />
    </form>
  );
}
