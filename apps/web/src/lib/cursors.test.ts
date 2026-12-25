import { parseCursors, withParams } from './cursors';

describe('parseCursors', () => {
  it('splits and trims', () => {
    expect(parseCursors('a, b,,c')).toEqual(['a', 'b', 'c']);
    expect(parseCursors(undefined)).toEqual([]);
  });

  it('drops oversized cursors and caps the trail', () => {
    expect(parseCursors('x'.repeat(201))).toEqual([]);
    expect(parseCursors(Array.from({ length: 30 }, (_, i) => `c${i}`).join(',')).length).toBe(20);
  });
});

describe('withParams', () => {
  it('skips empty values and joins arrays', () => {
    expect(withParams('/', { category: undefined, cursors: [] })).toBe('/');
    expect(withParams('/', { category: 'padel', cursors: ['a', 'b'] })).toBe(
      '/?category=padel&cursors=a%2Cb',
    );
  });
  it('extends a path that already has a query', () => {
    expect(withParams('/w?theme=dark', { court: 'c' })).toBe('/w?theme=dark&court=c');
  });
});
