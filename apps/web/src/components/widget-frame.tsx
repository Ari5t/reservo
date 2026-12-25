'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';

/**
 * The widget's side of the messages: it tells the host page its height, and passes on a booking the
 * popup confirms. `origin` is the host page's, checked against the venue's list; without it the host
 * page is told nothing.
 */
export function WidgetFrame({ origin, children }: { origin: string | null; children: ReactNode }) {
  const t = useTranslations('widget');
  const router = useRouter();
  const [booked, setBooked] = useState(false);

  useEffect(() => {
    if (!origin) return;
    const observer = new ResizeObserver(() => {
      const height = Math.ceil(document.documentElement.getBoundingClientRect().height);
      window.parent.postMessage({ type: 'reservo:height', height }, origin);
    });
    observer.observe(document.body);
    return () => observer.disconnect();
  }, [origin]);

  useEffect(() => {
    const seen = new Set<string>();
    const receive = (event: MessageEvent) => {
      // Only Reservo's own origin, and only a window this widget opened.
      if (event.origin !== window.location.origin) return;
      const popup = event.source as Window | null;
      if (!popup || popup === window || popup.opener !== window) return;
      const { type, bookingId } = (event.data ?? {}) as { type?: unknown; bookingId?: unknown };
      if (type !== 'reservo:booked' || typeof bookingId !== 'string') return;
      popup.postMessage({ type: 'reservo:received' }, window.location.origin);
      if (seen.has(bookingId)) return;
      seen.add(bookingId);
      setBooked(true);
      if (origin) window.parent.postMessage({ type: 'reservo:booked', bookingId }, origin);
      // The slot is taken now.
      router.refresh();
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [origin, router]);

  return (
    <>
      <p role="status" className={booked ? 'mb-3 mt-0 font-semibold text-success' : 'm-0'}>
        {booked ? t('booked') : ''}
      </p>
      {children}
    </>
  );
}
