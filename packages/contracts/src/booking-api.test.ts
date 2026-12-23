import { randomUUID } from 'node:crypto';
import {
  bookingCancelDto,
  bookingCreateDto,
  bookingListQuery,
  ownerBookingListQuery,
  parseEvent,
} from './index.js';

const body = () => ({
  venueId: randomUUID(),
  serviceId: randomUUID(),
  resourceId: randomUUID(),
  startsAt: '2027-01-15T18:00:00+01:00',
});
const paths = (r: { error?: { issues: { path: PropertyKey[] }[] } }) =>
  r.error?.issues.map((i) => i.path.join('.')) ?? [];

describe('bookingCreateDto', () => {
  test('a valid body parses', () => {
    expect(bookingCreateDto.safeParse(body()).success).toBe(true);
  });

  test('missing startsAt fails naming it', () => {
    const { startsAt: _startsAt, ...rest } = body();
    expect(paths(bookingCreateDto.safeParse(rest))).toContain('startsAt');
  });

  test('a timestamp without offset fails', () => {
    const result = bookingCreateDto.safeParse({ ...body(), startsAt: '2027-01-15T18:00:00' });
    expect(paths(result)).toContain('startsAt');
  });

  test('an extra field fails', () => {
    expect(bookingCreateDto.safeParse({ ...body(), userId: randomUUID() }).success).toBe(false);
  });
});

describe('bookingListQuery', () => {
  test('limit 1 to 50 parses to a number', () => {
    expect(bookingListQuery.parse({ limit: '50' }).limit).toBe(50);
  });

  test.each(['0', '51'])('limit %s fails', (limit) => {
    expect(bookingListQuery.safeParse({ limit }).success).toBe(false);
  });
});

describe('ownerBookingListQuery', () => {
  test('from takes an offset timestamp; limit and cursor parse as for clients', () => {
    const parsed = ownerBookingListQuery.parse({
      from: '2027-01-15T00:00:00+00:00',
      limit: '50',
      cursor: 'abc',
    });
    expect(parsed).toEqual({ from: '2027-01-15T00:00:00+00:00', limit: 50, cursor: 'abc' });
    expect(ownerBookingListQuery.parse({})).toEqual({});
  });

  test.each([{ from: '2027-01-15' }, { from: '2027-01-15T00:00:00' }, { limit: '51' }, { x: '1' }])(
    'rejects %j',
    (query) => {
      expect(ownerBookingListQuery.safeParse(query).success).toBe(false);
    },
  );
});

describe('bookingCancelDto', () => {
  test('a padded reason is trimmed; 500 characters pass', () => {
    expect(bookingCancelDto.parse({ reason: '  Flooded ' })).toEqual({ reason: 'Flooded' });
    expect(bookingCancelDto.safeParse({ reason: 'a'.repeat(500) }).success).toBe(true);
  });

  test.each([{}, { reason: '' }, { reason: '   ' }, { reason: 'a'.repeat(501) }])(
    'rejects %j naming reason',
    (body) => {
      expect(paths(bookingCancelDto.safeParse(body))).toEqual(['reason']);
    },
  );
});

describe('booking.cancelled says who and why', () => {
  const event = (extra: object) => ({
    eventId: randomUUID(),
    type: 'booking.cancelled',
    version: 1,
    occurredAt: '2027-01-10T12:00:00Z',
    data: {
      bookingId: randomUUID(),
      venueId: randomUUID(),
      resourceId: randomUUID(),
      startsAt: '2027-01-15T18:00:00Z',
      endsAt: '2027-01-15T19:00:00Z',
      ...extra,
    },
  });

  test('cancelled by the owner with a reason parses', () => {
    expect(() =>
      parseEvent(event({ cancelledBy: 'owner', reason: 'Court flooded' })),
    ).not.toThrow();
  });

  test('an event from before the new fields parses', () => {
    expect(() => parseEvent(event({}))).not.toThrow();
  });

  test('an unknown canceller fails naming cancelledBy', () => {
    expect(() => parseEvent(event({ cancelledBy: 'robot' }))).toThrow(/cancelledBy/);
  });
});
