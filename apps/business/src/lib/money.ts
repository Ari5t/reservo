/** Currencies a new venue can choose: all have two decimals, which the functions below assume. */
export const currencies = ['EUR', 'UAH', 'USD', 'GBP', 'PLN', 'CZK', 'CHF'] as const;

/** The catalog's upper limit for a price, in minor units. */
const MAX_MINOR = 100_000_000;

/**
 * Typed text as minor units, without floating point: digits with at most two decimals after a dot
 * or a comma. Anything else is undefined.
 */
export function parseMoney(text: string): number | undefined {
  const match = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) return undefined;
  const minor = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return minor <= MAX_MINOR ? minor : undefined;
}

/** Minor units as the text a price field starts with: `2850` is `28.50`. */
export const moneyText = (minor: number): string =>
  minor % 100 === 0 ? String(minor / 100) : (minor / 100).toFixed(2);

/**
 * Prices are minor units.
 * shortcut: divides by 100, which holds for the currencies offered here; revisit with the first
 * zero- or three-decimal currency.
 */
export function formatMoney(minor: number, currency: string): string {
  // Whole amounts drop the fraction: €52, but €52.50.
  const digits = minor % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
  }).format(minor / 100);
}
