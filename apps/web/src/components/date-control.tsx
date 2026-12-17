'use client';

import { parseDate } from '@internationalized/date';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { withParams } from '../lib/cursors';
import { Calendar } from './solune';

/** Picks the day a bookings list starts from; any day, past or future. */
export function DateControl({ path, date, label }: { path: string; date: string; label: string }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  return (
    <Calendar
      aria-label={label}
      value={parseDate(date)}
      onChange={(next) =>
        startTransition(() => router.replace(withParams(path, { date: next.toString() })))
      }
    />
  );
}
