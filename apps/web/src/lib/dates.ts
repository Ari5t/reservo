import { CalendarDate, fromDate, parseDate, toCalendarDate } from '@internationalized/date';
import { MAX_AVAILABILITY_DAYS } from '@reservo/contracts';

export interface DateWindow {
  /** Today in the venue's zone, `YYYY-MM-DD`. */
  min: string;
  /** Last bookable day: the availability window ends here. */
  max: string;
}

/** Today through the last day the catalog answers for, in the venue's time zone. */
export function dateWindow(timeZone: string, now: Date = new Date()): DateWindow {
  const first = toCalendarDate(fromDate(now, timeZone));
  return { min: first.toString(), max: first.add({ days: MAX_AVAILABILITY_DAYS - 1 }).toString() };
}

/** The requested day when it lies inside the window, otherwise today. */
export function resolveDate(requested: string | undefined, window: DateWindow): string {
  if (!requested || !/^\d{4}-\d{2}-\d{2}$/.test(requested)) return window.min;
  let date: CalendarDate;
  try {
    date = parseDate(requested);
  } catch {
    return window.min;
  }
  return date.compare(parseDate(window.min)) < 0 || date.compare(parseDate(window.max)) > 0
    ? window.min
    : requested;
}
