'use client';

import { useTranslations } from 'next-intl';
import { useRef } from 'react';
import type { Interval } from '../lib/hours';
import { Button, IconButton } from './solune';
import { TimeInput } from './time-input';

/**
 * The time intervals of one day or date, inside a named group: the name, the intervals side by side
 * and the button that adds one, in one row where they fit.
 */
export function Intervals({
  legend,
  intervals,
  onChange,
  error,
  hintId,
}: {
  legend: string;
  intervals: Interval[];
  onChange: (intervals: Interval[]) => void;
  error?: string | undefined;
  /** The text that says what `00:00` means as an end. */
  hintId: string;
}) {
  const t = useTranslations('intervals');
  const add = useRef<HTMLSpanElement>(null);
  const set = (index: number, patch: Partial<Interval>) =>
    onChange(intervals.map((i, k) => (k === index ? { ...i, ...patch } : i)));

  return (
    <fieldset className="m-0 grid min-w-0 gap-x-4 border-0 p-0 py-2 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
      {/* Floated, a legend becomes an ordinary box that the grid can place. */}
      <legend className="float-left mb-1 p-0 font-medium sm:mb-0 sm:pt-7">{legend}</legend>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        {intervals.length === 0 && (
          <p className="m-0 flex h-10 items-center text-muted">{t('closed')}</p>
        )}
        {intervals.map((interval, index) => (
          <div key={index} className="flex items-end gap-2">
            <TimeInput
              label={t('from')}
              value={interval.start}
              onChange={(start) => set(index, { start })}
              isInvalid={Boolean(error)}
            />
            <TimeInput
              label={t('until')}
              aria-describedby={hintId}
              value={interval.end}
              onChange={(end) => set(index, { end })}
              isInvalid={Boolean(error)}
            />
            <IconButton
              label={t('removeLabel', { number: index + 1, name: legend })}
              onPress={() => {
                // The row goes, so the focus moves to the button that adds one.
                add.current?.querySelector('button')?.focus();
                onChange(intervals.filter((_, k) => k !== index));
              }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </IconButton>
          </div>
        ))}
        <span ref={add} className="-ml-4 sm:ml-0">
          <Button
            variant="ghost"
            aria-label={t('addLabel', { name: legend })}
            onPress={() => onChange([...intervals, { start: '', end: '' }])}
          >
            {t('add')}
          </Button>
        </span>
        {error && (
          <p role="alert" className="m-0 w-full text-danger">
            {legend}: {error}
          </p>
        )}
      </div>
    </fieldset>
  );
}
