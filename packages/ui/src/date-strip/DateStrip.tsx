import type { CalendarDate } from '@internationalized/date';
import { useId } from 'react';
import {
  Label,
  ToggleButton,
  ToggleButtonGroup,
  useLocale,
  type Selection,
} from 'react-aria-components';
import { parseDate } from '@internationalized/date';
import styles from './DateStrip.module.css';

export interface DateStripProps {
  label: string;
  /** First day shown. */
  startDate: CalendarDate;
  /** How many consecutive days to show. Defaults to 7. */
  days?: number;
  /** Days before it are shown and cannot be picked. */
  minValue?: CalendarDate;
  /** Days after it are shown and cannot be picked. */
  maxValue?: CalendarDate;
  value?: CalendarDate;
  onChange?: (date: CalendarDate) => void;
}

export function DateStrip({
  label,
  startDate,
  days = 7,
  minValue,
  maxValue,
  value,
  onChange,
}: DateStripProps) {
  const labelId = useId();
  const { locale } = useLocale();
  // A CalendarDate has no time zone, so format it as UTC midnight in UTC.
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const day = new Intl.DateTimeFormat(locale, { day: 'numeric', timeZone: 'UTC' });
  const items = Array.from({ length: days }, (_, i) => startDate.add({ days: i }));
  const onSelectionChange = (keys: Selection) => {
    const [key] = keys === 'all' ? [] : keys;
    if (key !== undefined) onChange?.(parseDate(String(key)));
  };
  return (
    <div className={styles['strip']}>
      <Label id={labelId} className={styles['label']}>
        {label}
      </Label>
      <ToggleButtonGroup
        aria-labelledby={labelId}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={value ? [value.toString()] : undefined}
        onSelectionChange={onSelectionChange}
        className={styles['days']}
        style={{ gridTemplateColumns: `repeat(${days}, minmax(3.25rem, 1fr))` }}
      >
        {items.map((d) => {
          const instant = d.toDate('UTC');
          return (
            <ToggleButton
              key={d.toString()}
              id={d.toString()}
              isDisabled={
                (minValue && d.compare(minValue) < 0) || (maxValue && d.compare(maxValue) > 0)
              }
              className={styles['day']}
            >
              <span className={styles['weekday']}>{weekday.format(instant)}</span>
              <span className={styles['number']}>{day.format(instant)}</span>
            </ToggleButton>
          );
        })}
      </ToggleButtonGroup>
    </div>
  );
}
