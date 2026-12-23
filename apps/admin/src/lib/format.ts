const LOCALE = 'en';

/**
 * Prices are minor units.
 * shortcut: divides by 100, which holds for every currency the catalog uses (2 decimals);
 * revisit with the first zero- or three-decimal currency.
 */
export function formatMoney(minor: number, currency: string): string {
  const digits = minor % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
  }).format(minor / 100);
}

/** For example `Dec 1, 2026`. Staff do not share a time zone, so pages say the dates are UTC. */
export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(iso),
  );
}

/** For example `Mon, Jul 15, 2030`, where the venue is. */
export function formatDateIn(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone,
  }).format(new Date(iso));
}

/** For example `18:00`, where the venue is. */
export function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(new Date(iso));
}

/** Monday for 1 through Sunday for 7, as the catalog numbers them. */
export function weekdayName(weekday: number): string {
  // 2024-01-01 was a Monday.
  return new Intl.DateTimeFormat(LOCALE, { weekday: 'long', timeZone: 'UTC' }).format(
    Date.UTC(2024, 0, weekday),
  );
}
