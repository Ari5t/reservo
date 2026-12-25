'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { readNote, writeNote } from '../lib/widget-note';

/** How long the widget has to answer before the popup stops waiting for it. */
const ANSWER_MS = 1500;

/**
 * On a confirmed booking of a tab that came from a widget: tell the widget and close. When nothing
 * answers (the host page is gone, or a payment page cut the link), offer the way back.
 */
export function WidgetReturn({ venueId, bookingId }: { venueId: string; bookingId: string }) {
  const t = useTranslations('widget');
  const [back, setBack] = useState<string>();

  useEffect(() => {
    const note = readNote();
    if (note?.venueId !== venueId || (note.bookingId && note.bookingId !== bookingId)) return;
    writeNote({ ...note, bookingId });
    const opener = window.opener as Window | null;
    const timer = setTimeout(() => setBack(note.origin), opener ? ANSWER_MS : 0);
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== opener) return;
      if ((event.data as { type?: unknown } | null)?.type !== 'reservo:received') return;
      writeNote(undefined);
      window.close();
      // A browser may refuse to close a tab it did not open by script.
      if (!window.closed) setBack(note.origin);
    };
    window.addEventListener('message', receive);
    opener?.postMessage({ type: 'reservo:booked', bookingId }, window.location.origin);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('message', receive);
    };
  }, [venueId, bookingId]);

  if (!back) return null;
  return (
    <p className="mt-6">
      <a
        href={back}
        onClick={(event) => {
          writeNote(undefined);
          window.close();
          if (window.closed) event.preventDefault();
        }}
      >
        {t('back')}
      </a>
    </p>
  );
}
