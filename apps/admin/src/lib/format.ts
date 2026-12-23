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

/** Monday for 1 through Sunday for 7, as the catalog numbers them. */
export function weekdayName(weekday: number): string {
  // 2024-01-01 was a Monday.
  return new Intl.DateTimeFormat(LOCALE, { weekday: 'long', timeZone: 'UTC' }).format(
    Date.UTC(2024, 0, weekday),
  );
}
