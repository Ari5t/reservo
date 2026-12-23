import { formatDateIn, formatTime, formatDay, formatMoney, weekdayName } from './format';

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

it('shows a booking in the venue time zone', () => {
  const at = '2030-07-15T23:30:00Z';
  expect(formatDateIn(at, 'Europe/Lisbon')).toBe('Tue, Jul 16, 2030');
  expect(formatTime(at, 'Europe/Lisbon')).toBe('00:30');
});
