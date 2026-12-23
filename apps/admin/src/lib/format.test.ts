import { formatDay, formatMoney, weekdayName } from './format';

it('formats minor units', () => {
  expect(formatMoney(2400, 'EUR')).toBe('€24');
  expect(formatMoney(2450, 'EUR')).toBe('€24.50');
});

it('formats a date in UTC', () => {
  expect(formatDay('2026-12-01T23:30:00.000Z')).toBe('Dec 1, 2026');
});

it('names ISO weekdays', () => {
  expect([1, 7].map(weekdayName)).toEqual(['Monday', 'Sunday']);
});
