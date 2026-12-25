'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { writeNote, type WidgetNote } from '../lib/widget-note';

/** Notes where the tab came from and replaces itself with `to`. It holds nothing. */
export function WidgetDoorway({ to, note }: { to: string; note: WidgetNote | undefined }) {
  const t = useTranslations('widget');
  useEffect(() => {
    writeNote(note);
    window.location.replace(to);
  }, [to, note]);
  return <p role="status">{t('opening')}</p>;
}
