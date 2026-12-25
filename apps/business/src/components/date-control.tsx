'use client';

import { parseDate } from '@internationalized/date';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { DateValue } from 'react-aria-components';
import { withParams } from '../lib/cursors';
import { DatePicker } from './solune';

/** Picks the day a bookings list starts from; any day from 2000 on, past or future. */
export function DateControl({ path, date, label }: { path: string; date: string; label: string }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [field, setField] = useState<{ date: string; value: DateValue | null }>({
    date,
    value: parseDate(date),
  });
  // The address can change under the field, for example with "Back".
  if (field.date !== date) setField({ date, value: parseDate(date) });
  return (
    <DatePicker
      label={label}
      value={field.value}
      onChange={(value) => {
        setField({ date, value });
        // A typed year passes through 2, 20 and 202, and each is a complete date to the field.
        if (value && value.year >= 2000 && value.toString() !== date) {
          startTransition(() =>
            router.replace(withParams(path, { date: value.toString() }), { scroll: false }),
          );
        }
      }}
    />
  );
}
