import { formatMoney, moneyText, parseMoney } from './money';

describe('parseMoney', () => {
  it.each([
    ['28', 2800],
    ['28.5', 2850],
    ['28.50', 2850],
    ['28,05', 2805],
    ['0', 0],
    [' 19.99 ', 1999],
    ['1000000', 100_000_000],
  ])('reads %j as %d', (text, minor) => {
    expect(parseMoney(text)).toBe(minor);
  });

  it.each(['28.505', '-1', '+1', 'abc', '', '1.', '.5', '1 000', '1e3', '1000000.01'])(
    'refuses %j',
    (text) => {
      expect(parseMoney(text)).toBeUndefined();
    },
  );
});

describe('formatMoney', () => {
  it('drops the fraction of whole amounts only', () => {
    expect(formatMoney(3600, 'EUR')).toBe('€36');
    expect(formatMoney(2850, 'EUR')).toBe('€28.50');
  });

  it('round-trips what a price field starts with', () => {
    expect(moneyText(2850)).toBe('28.50');
    expect(parseMoney(moneyText(2805))).toBe(2805);
    expect(moneyText(2400)).toBe('24');
  });
});
