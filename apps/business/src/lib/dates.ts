import { fromDate, parseDate, toCalendarDate, toZoned } from '@internationalized/date';

/** The requested `YYYY-MM-DD` when it is a real date, otherwise today in the zone. */
export function resolveFromDate(
  requested: string | undefined,
  timeZone: string,
  now: Date = new Date(),
): string {
  if (requested && /^\d{4}-\d{2}-\d{2}$/.test(requested)) {
    try {
      return parseDate(requested).toString();
    } catch {
      // Not a calendar date: fall through to today.
    }
  }
  return toCalendarDate(fromDate(now, timeZone)).toString();
}

/** The instant a local date starts in the zone, as a UTC timestamp. */
export const startOfLocalDay = (date: string, timeZone: string): string =>
  toZoned(parseDate(date), timeZone).toDate().toISOString();
