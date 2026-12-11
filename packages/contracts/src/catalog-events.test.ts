import { randomUUID } from 'node:crypto';
import {
  bookingCancelledV1,
  bookingConfirmedV1,
  bookingHeldV1,
  parseEvent,
  venueUpdatedV1,
} from './index.js';

const envelope = (type: string, data: Record<string, unknown>) => ({
  eventId: randomUUID(),
  type,
  version: 1,
  occurredAt: new Date().toISOString(),
  data,
});
const period = () => ({
  bookingId: randomUUID(),
  venueId: randomUUID(),
  resourceId: randomUUID(),
  startsAt: '2027-01-15T18:00:00Z',
  endsAt: '2027-01-15T19:30:00Z',
});
const paths = (r: { error?: { issues: { path: PropertyKey[] }[] } }) =>
  r.error?.issues.map((i) => i.path.join('.')) ?? [];

describe('venue.updated v1', () => {
  test('a valid event parses', () => {
    const event = venueUpdatedV1.parse(
      envelope('venue.updated', { venueId: randomUUID(), revision: 5 }),
    );
    expect(event.data.revision).toBe(5);
  });

  test('revision 0 fails', () => {
    const event = envelope('venue.updated', { venueId: randomUUID(), revision: 0 });
    expect(venueUpdatedV1.safeParse(event).success).toBe(false);
  });
});

describe('booking lifecycle v1', () => {
  const held = () =>
    envelope('booking.held', {
      ...period(),
      userId: randomUUID(),
      holdExpiresAt: '2027-01-15T17:10:00Z',
      price: 2400,
      currency: 'EUR',
    });

  test('held event parses, also through the registry', () => {
    expect(bookingHeldV1.safeParse(held()).success).toBe(true);
    expect(parseEvent(held()).type).toBe('booking.held');
  });

  test('held event without holdExpiresAt fails naming it', () => {
    const event = held();
    delete (event.data as Record<string, unknown>).holdExpiresAt;
    expect(paths(bookingHeldV1.safeParse(event))).toContain('data.holdExpiresAt');
  });

  test.each([
    ['missing', undefined],
    ['fractional', 24.5],
  ])('held event with %s price fails naming price', (_name, price) => {
    const event = held();
    (event.data as Record<string, unknown>).price = price;
    expect(paths(bookingHeldV1.safeParse(event))).toContain('data.price');
  });

  test('held event with a lowercase currency fails naming currency', () => {
    const event = held();
    (event.data as Record<string, unknown>).currency = 'eur';
    expect(paths(bookingHeldV1.safeParse(event))).toContain('data.currency');
  });

  test.each([
    ['equal', '2027-01-15T18:00:00Z'],
    ['before', '2027-01-15T17:00:00Z'],
  ])('confirmed event with endsAt %s startsAt fails', (_name, endsAt) => {
    const event = envelope('booking.confirmed', { ...period(), userId: randomUUID(), endsAt });
    expect(paths(bookingConfirmedV1.safeParse(event))).toContain('data.endsAt');
  });

  test('timestamp with an offset instead of Z fails', () => {
    const event = envelope('booking.cancelled', {
      ...period(),
      startsAt: '2027-01-15T18:00:00+01:00',
    });
    expect(bookingCancelledV1.safeParse(event).success).toBe(false);
  });

  test('extra field fails', () => {
    const event = envelope('booking.cancelled', { ...period(), userId: randomUUID() });
    expect(bookingCancelledV1.safeParse(event).success).toBe(false);
  });
});
