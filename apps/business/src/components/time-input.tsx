'use client';

import { useState } from 'react';
import { timeText, toTime } from '../lib/hours';
import { TimeField } from './solune';

interface TimeInputProps {
  label: string;
  /** `HH:mm`, or empty while unfinished. Leave out for a field that keeps its own. */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Posts `HH:mm` under this name: the kit's own `name` would post seconds. */
  name?: string;
  description?: string;
  errorMessage?: string;
  isInvalid?: boolean;
  isRequired?: boolean;
  'aria-describedby'?: string | undefined;
}

/** A 24-hour time field that speaks `HH:mm`. */
export function TimeInput({ value, defaultValue, onChange, name, ...props }: TimeInputProps) {
  const [own, setOwn] = useState(defaultValue ?? '');
  const text = value ?? own;
  return (
    <>
      <TimeField
        {...props}
        hourCycle={24}
        value={toTime(text)}
        onChange={(time) => {
          const next = timeText(time);
          setOwn(next);
          onChange?.(next);
        }}
      />
      {name && <input type="hidden" name={name} value={text} />}
    </>
  );
}
