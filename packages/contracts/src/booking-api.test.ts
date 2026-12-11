import { randomUUID } from 'node:crypto';
import { bookingCreateDto, bookingListQuery } from './index.js';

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
