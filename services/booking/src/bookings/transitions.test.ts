import { bookingStatuses } from '@reservo/contracts';
import { ALLOWED, canTransition } from './transitions.js';

const allowed = new Set([
  'held>confirmed',
  'held>cancelled',
  'held>expired',
  'confirmed>cancelled',
]);

describe.each(bookingStatuses)('from %s', (from) => {
  test.each(bookingStatuses)('to %s', (to) => {
    expect(canTransition(from, to)).toBe(allowed.has(`${from}>${to}`));
  });
});

test('cancelled and expired are final', () => {
  expect(ALLOWED.cancelled).toEqual([]);
  expect(ALLOWED.expired).toEqual([]);
});
