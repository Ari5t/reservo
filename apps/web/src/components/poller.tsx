'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/**
 * Re-renders the server page every `everyMs` until `stopAt` (epoch ms). Mounted only while the
 * state it waits for can still change; the page drops it when that state is reached.
 */
export function Poller({ everyMs, stopAt }: { everyMs: number; stopAt: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (Date.now() > stopAt) clearInterval(timer);
      else router.refresh();
    }, everyMs);
    return () => clearInterval(timer);
  }, [router, everyMs, stopAt]);
  return null;
}
