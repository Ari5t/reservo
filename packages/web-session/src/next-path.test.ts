import { loginHref, safeNext } from './next-path.js';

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
