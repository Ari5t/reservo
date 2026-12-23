'use client';

import { useTranslations } from 'next-intl';
import { useId, useRef } from 'react';
import type { Interval } from '../lib/hours';
import { Button, TextField } from './solune';

/** The rows of time intervals of one day or date, inside a named group. */
export function Intervals({
  legend,
  intervals,
  onChange,
  error,
}: {
  legend: string;
  intervals: Interval[];
  onChange: (intervals: Interval[]) => void;
  error?: string | undefined;
}) {
  const t = useTranslations('intervals');
  const hint = useId();
  const add = useRef<HTMLSpanElement>(null);
  const set = (index: number, patch: Partial<Interval>) =>
    onChange(intervals.map((i, k) => (k === index ? { ...i, ...patch } : i)));

  return (
    <fieldset className="m-0 flex flex-col items-start gap-3 border-0 p-0">
      <legend className="mb-2 p-0 font-medium">{legend}</legend>
      {intervals.length === 0 && <p className="m-0 text-muted">{t('closed')}</p>}
      {intervals.map((interval, index) => (
        <div key={index} className="flex flex-wrap items-end gap-3">
          <TextField
            label={t('from')}
            type="time"
            value={interval.start}
            onChange={(start) => set(index, { start })}
            isInvalid={Boolean(error)}
          />
          <TextField
            label={t('until')}
            type="time"
            aria-describedby={hint}
            value={interval.end}
            onChange={(end) => set(index, { end })}
            isInvalid={Boolean(error)}
          />
          <Button
            variant="secondary"
            aria-label={t('removeLabel', { number: index + 1, name: legend })}
            onPress={() => {
              // The row goes, so the focus moves to the button that adds one.
              add.current?.querySelector('button')?.focus();
              onChange(intervals.filter((_, k) => k !== index));
            }}
          >
            {t('remove')}
          </Button>
        </div>
      ))}
      {intervals.length > 0 && (
        <p id={hint} className="m-0 text-sm text-muted">
          {t('midnight')}
        </p>
      )}
      {error && (
        <p role="alert" className="m-0 text-danger">
          {legend}: {error}
        </p>
      )}
      <span ref={add}>
        <Button
          variant="secondary"
          aria-label={t('addLabel', { name: legend })}
          onPress={() => onChange([...intervals, { start: '', end: '' }])}
        >
          {t('add')}
        </Button>
      </span>
    </fieldset>
  );
}
