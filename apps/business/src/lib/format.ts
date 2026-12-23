const LOCALE = 'en';

/** `1` is Monday, `7` Sunday, as in the catalog; 2024-01-01 was a Monday. */
export function weekdayName(weekday: number, length: 'short' | 'long' = 'short'): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: length, timeZone: 'UTC' }).format(
    Date.UTC(2024, 0, weekday),
  );
}

/** 24-hour wall time in the given zone, for example `18:00`. */
export function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(new Date(iso));
}

/** Date in the given zone, for example `Fri, Jan 15, 2027`. */
export function formatDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone,
  }).format(new Date(iso));
}
