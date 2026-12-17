import {
  Button,
  Calendar as AriaCalendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  Heading,
  type CalendarProps as AriaCalendarProps,
  type DateValue,
} from 'react-aria-components';
import styles from './Calendar.module.css';

export type CalendarProps = Pick<
  AriaCalendarProps<DateValue>,
  | 'value'
  | 'defaultValue'
  | 'onChange'
  | 'minValue'
  | 'maxValue'
  | 'isDateUnavailable'
  | 'isDisabled'
  | 'aria-label'
  | 'autoFocus'
>;

export function Calendar(props: CalendarProps) {
  return (
    <AriaCalendar {...props} className={styles['calendar']}>
      <div className={styles['header']}>
        <Button slot="previous" className={styles['nav']}>
          <span aria-hidden="true">‹</span>
        </Button>
        <Heading className={styles['heading']} />
        <Button slot="next" className={styles['nav']}>
          <span aria-hidden="true">›</span>
        </Button>
      </div>
      <CalendarGrid className={styles['grid']}>
        <CalendarGridHeader>
          {(day) => <CalendarHeaderCell className={styles['weekday']}>{day}</CalendarHeaderCell>}
        </CalendarGridHeader>
        <CalendarGridBody>
          {(date) => <CalendarCell date={date} className={styles['cell']} />}
        </CalendarGridBody>
      </CalendarGrid>
    </AriaCalendar>
  );
}
