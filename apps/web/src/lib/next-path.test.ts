import { homeFor, parseBookingNext } from './next-path';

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
