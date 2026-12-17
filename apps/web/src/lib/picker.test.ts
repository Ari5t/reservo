import { groupByPartOfDay, isPeak, partOfDay, resolveChoice } from './picker';

const services = [
  { id: 's1', resourceIds: ['c1', 'c2'] },
  { id: 's2', resourceIds: ['c3', 'gone'] },
];
const active = new Set(['c1', 'c2', 'c3']);

describe('resolveChoice', () => {
  it('defaults to the first service and court', () => {
    expect(resolveChoice(services, active, {})).toEqual({ serviceId: 's1', resourceId: 'c1' });
  });

  it('keeps a valid request', () => {
    expect(resolveChoice(services, active, { service: 's1', court: 'c2' })).toEqual({
      serviceId: 's1',
      resourceId: 'c2',
    });
  });

  it('ignores a court the service does not offer or that is archived', () => {
    expect(resolveChoice(services, active, { service: 's2', court: 'c1' })?.resourceId).toBe('c3');
    expect(resolveChoice(services, active, { service: 's2', court: 'gone' })?.resourceId).toBe(
      'c3',
    );
  });

  it('ignores an unknown service', () => {
    expect(resolveChoice(services, active, { service: 'nope' })?.serviceId).toBe('s1');
  });

  it('returns undefined when nothing is bookable', () => {
    expect(resolveChoice([], active, {})).toBeUndefined();
    expect(resolveChoice([{ id: 's', resourceIds: ['x'] }], active, {})).toBeUndefined();
  });
});

describe('partOfDay', () => {
  it('splits the day at 12:00 and 18:00 in the venue zone', () => {
    const at = (h: string) => partOfDay(`2027-01-15T${h}:00Z`, 'Europe/Lisbon');
    expect([at('11:59'), at('12:00'), at('17:59'), at('18:00'), at('00:00')]).toEqual([
      'morning',
      'afternoon',
      'afternoon',
      'evening',
      'morning',
    ]);
  });

  it('uses the venue wall clock, not UTC', () => {
    expect(partOfDay('2027-01-15T10:00:00Z', 'Asia/Tokyo')).toBe('evening');
  });
});

describe('groupByPartOfDay', () => {
  it('keeps order and omits empty parts', () => {
    const slots = [
      { start: '2027-01-15T09:00:00Z' },
      { start: '2027-01-15T18:00:00Z' },
      { start: '2027-01-15T19:00:00Z' },
    ];
    const groups = groupByPartOfDay(slots, 'Europe/Lisbon');
    expect(groups.map((g) => [g.part, g.slots.length])).toEqual([
      ['morning', 1],
      ['evening', 2],
    ]);
  });
});

describe('isPeak', () => {
  it('is true only above the base price', () => {
    expect([isPeak(4000, 4000), isPeak(5200, 4000), isPeak(3000, 4000)]).toEqual([
      false,
      true,
      false,
    ]);
  });
});
