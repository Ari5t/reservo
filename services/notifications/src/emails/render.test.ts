import { formatPeriod, render } from './render.js';

const booking = {
  bookingId: '6f1c1f0e-0000-4000-8000-000000000001',
  startsAt: '2027-01-15T18:00:00.000Z',
  endsAt: '2027-01-15T19:00:00.000Z',
};
const lisbon = { name: 'Padel Club Lisboa', timeZone: 'Europe/Lisbon' };

test('confirmation names the venue, local time with zone and the booking id', () => {
  const email = render('confirmed', booking, lisbon);
  expect(email.subject).toBe('Booking confirmed');
  expect(email.body).toContain('Padel Club Lisboa');
  expect(email.body).toContain('Fri 15 Jan 2027, 18:00–19:00 Europe/Lisbon');
  expect(email.body).toContain(booking.bookingId);
});

test('cancellation has its own subject and wording', () => {
  const email = render('cancelled', booking, lisbon);
  expect(email.subject).toBe('Booking cancelled');
  expect(email.body).toContain('was cancelled');
});

test('summer time shifts the local clock by an hour', () => {
  expect(formatPeriod('2027-07-15T18:00:00Z', '2027-07-15T19:00:00Z', 'Europe/Lisbon')).toBe(
    'Thu 15 Jul 2027, 19:00–20:00 Europe/Lisbon',
  );
});

test('midnight is 00:00, not 24:00', () => {
  expect(formatPeriod('2027-01-15T23:00:00Z', '2027-01-16T00:00:00Z', 'UTC')).toBe(
    'Fri 15 Jan 2027, 23:00–00:00 UTC',
  );
});

test('without a venue the email has no venue name and uses UTC', () => {
  const email = render('confirmed', booking, null);
  expect(email.body).toContain('Your booking is confirmed.');
  expect(email.body).toContain('18:00–19:00 UTC');
});

test.each([
  ['owner', 'was cancelled by the venue.'],
  ['staff', 'was cancelled by Reservo.'],
] as const)('a cancellation by %s says so, why, and that it is refunded', (cancelledBy, text) => {
  const email = render('cancelled', { ...booking, cancelledBy, reason: 'Court flooded' }, lisbon);
  expect(email.body).toContain(text);
  expect(email.body).toContain('Reason: Court flooded');
  expect(email.body).toContain('If you have paid, the full amount will be refunded.');
});

test.each([{ cancelledBy: 'client' as const }, {}])(
  'a cancellation with %j adds no canceller, reason or refund line',
  (extra) => {
    const email = render('cancelled', { ...booking, ...extra }, lisbon);
    expect(email.body).toContain('was cancelled.\n');
    expect(email.body).not.toMatch(/Reason|refunded/);
  },
);
