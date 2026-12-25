'use client';

import { useId } from 'react';
import { Checkbox } from './solune';

interface ChoicesProps {
  legend: string;
  name: string;
  options: { key: string; label: string }[];
  selected: string[];
  error?: string | undefined;
  /** The form's answer count: the boxes remount with `selected` after each answer. */
  n: number;
}

/** A group of checkboxes that posts one value per checked box. */
export function Choices({ legend, name, options, selected, error, n }: ChoicesProps) {
  const id = useId();
  return (
    <fieldset
      className="m-0 flex flex-wrap gap-x-3 gap-y-2 border-0 p-0"
      {...(error && { 'aria-describedby': id })}
    >
      <legend className="mb-2 p-0 font-medium">{legend}</legend>
      {options.map((option) => (
        <Checkbox
          key={`${option.key}-${n}`}
          name={name}
          value={option.key}
          defaultSelected={selected.includes(option.key)}
        >
          {option.label}
        </Checkbox>
      ))}
      {error && (
        <p id={id} role="alert" className="m-0 w-full text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
