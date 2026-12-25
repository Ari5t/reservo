'use client';

import { useTranslations } from 'next-intl';
import type { FormState } from '../server/refusal';
import { Alert } from './solune';

/** The page-level answer of a form: why it was refused. */
export function FormError({ error }: { error: FormState['error'] }) {
  const t = useTranslations('refusal');
  if (!error) return null;
  return <Alert tone="danger">{t(error)}</Alert>;
}

export function Saved({ when }: { when: boolean }) {
  const t = useTranslations('refusal');
  return (
    <p role="status" className="m-0 text-success">
      {when ? t('saved') : ''}
    </p>
  );
}
