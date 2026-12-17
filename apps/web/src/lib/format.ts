const LOCALE = 'en';

/**
 * Prices are minor units.
 * shortcut: divides by 100, which holds for every currency the catalog uses (2 decimals);
 * revisit with the first zero- or three-decimal currency.
 */
export function formatMoney(minor: number, currency: string): string {
  // Whole amounts drop the fraction: €52, but €52.50.
  const digits = minor % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
  }).format(minor / 100);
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

/** `Fri, Jan 15, 2027, 18:00-19:00` in the venue's zone. */
export function formatPeriod(startIso: string, endIso: string, timeZone: string): string {
  const start = formatTime(startIso, timeZone);
  const end = formatTime(endIso, timeZone);
  return `${formatDate(startIso, timeZone)}, ${start}–${end}`;
}
