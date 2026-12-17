import { homeFor, loginHref, parseBookingNext, safeNext } from './next-path';

describe('safeNext', () => {
  it.each(['/bookings', '/venues/abc?service=1&date=2027-01-15', '/'])('keeps %s', (path) => {
    expect(safeNext(path)).toBe(path);
  });

  it.each([
    '//evil',
    '//evil.example/x',
    'https://evil.example',
    'javascript:alert(1)',
    '/\\evil',
    'bookings',
    '/ok\r\nSet-Cookie: x=1',
    '',
  ])('replaces %j with /', (value) => {
    expect(safeNext(value)).toBe('/');
  });

  it('handles a missing value', () => {
    expect(safeNext(undefined)).toBe('/');
    expect(safeNext(null)).toBe('/');
  });
});

describe('loginHref', () => {
  it('encodes the target', () => {
    expect(loginHref('/venues/1?a=b&c=d')).toBe('/login?next=%2Fvenues%2F1%3Fa%3Db%26c%3Dd');
  });
});

describe('homeFor', () => {
  it('sends owners to the dashboard and everyone else to /', () => {
    expect(homeFor('owner')).toBe('/dashboard');
    expect(homeFor('client')).toBe('/');
    expect(homeFor(undefined)).toBe('/');
  });
});

describe('parseBookingNext', () => {
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const query = 'service=s1&court=c1&date=2027-01-15&slot=2027-01-15T18%3A00%3A00.000Z';

  it('reads a venue page with a full choice', () => {
    expect(parseBookingNext(`/venues/${id}?${query}`)).toEqual({
      venueId: id,
      service: 's1',
      court: 'c1',
      date: '2027-01-15',
      slot: '2027-01-15T18:00:00.000Z',
    });
  });

  it.each([
    ['a foreign URL', `https://evil.example/venues/${id}?${query}`],
    ['a protocol-relative URL', `//evil.example/venues/${id}?${query}`],
    ['a missing slot', `/venues/${id}?service=s1&court=c1&date=2027-01-15`],
    ['a non-uuid venue', `/venues/lisbon?${query}`],
    ['another page', `/bookings?${query}`],
    ['a nested path', `/venues/${id}/x?${query}`],
    ['nothing', undefined],
  ])('rejects %s', (_name, value) => {
    expect(parseBookingNext(value)).toBeUndefined();
  });
});
