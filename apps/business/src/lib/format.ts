const LOCALE = 'en';

/** `1` is Monday, `7` Sunday, as in the catalog; 2024-01-01 was a Monday. */
export function weekdayName(weekday: number, length: 'short' | 'long' = 'short'): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: length, timeZone: 'UTC' }).format(
    Date.UTC(2024, 0, weekday),
  );
}
