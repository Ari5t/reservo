import { newEvent } from '@reservo/messaging';
import { advances, busyRow, isBookingEvent } from './busy-projection.js';

const data = {
  bookingId: '6f1c1a52-7e3f-4f6e-9a39-1c1f3f0f1a01',
  venueId: '6f1c1a52-7e3f-4f6e-9a39-1c1f3f0f1a02',
  resourceId: '6f1c1a52-7e3f-4f6e-9a39-1c1f3f0f1a03',
  startsAt: '2027-01-15T18:00:00Z',
  endsAt: '2027-01-15T19:30:00Z',
};
const userId = '6f1c1a52-7e3f-4f6e-9a39-1c1f3f0f1a04';

test.each([
  ['held', 'confirmed', true],
  ['held', 'cancelled', true],
  ['held', 'expired', true],
  ['confirmed', 'cancelled', true],
  ['confirmed', 'held', false],
  ['cancelled', 'held', false],
  ['cancelled', 'confirmed', false],
  ['expired', 'confirmed', false],
  ['expired', 'cancelled', false],
  ['held', 'held', false],
] as const)('%s then %s advances: %s', (current, next, expected) => {
  expect(advances(current, next)).toBe(expected);
});

test('a held event maps to a row with its hold expiry', () => {
  const event = newEvent('booking.held', 1, {
    ...data,
    userId,
    holdExpiresAt: '2027-01-15T12:10:00Z',
    price: 2400,
    currency: 'EUR',
  });
  expect(busyRow(event)).toEqual({
    bookingId: data.bookingId,
    venueId: data.venueId,
    resourceId: data.resourceId,
    period: { start: new Date(data.startsAt), end: new Date(data.endsAt) },
    status: 'held',
    holdExpiresAt: new Date('2027-01-15T12:10:00Z'),
  });
});

test('a cancelled event maps to a final row with no hold expiry', () => {
  const event = newEvent('booking.cancelled', 1, data);
  expect(busyRow(event)).toMatchObject({ status: 'cancelled', holdExpiresAt: null });
});

test('only booking events are projected', () => {
  expect(isBookingEvent(newEvent('booking.expired', 1, data))).toBe(true);
  expect(isBookingEvent(newEvent('venue.updated', 1, { venueId: data.venueId, revision: 1 }))).toBe(
    false,
  );
});
