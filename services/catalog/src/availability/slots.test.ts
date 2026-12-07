import {
  type BusyInterval,
  type Calendar,
  calculateSlots,
  formatInstant,
  isoWeekday,
  type ServiceSpec,
  slotPrice,
  type SlotQuery,
} from './slots.js';

const h = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const every = (start: string, end: string) =>
  [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, start: h(start), end: h(end) }));

// Lisbon is UTC+00:00 in winter, so local times read the same as UTC in these tests.
const lisbon = (start = '08:00', end = '22:00'): Calendar => ({
  timeZone: 'Europe/Lisbon',
  openingHours: every(start, end),
  exceptions: [],
});
const service = (overrides: Partial<ServiceSpec> = {}): ServiceSpec => ({
  durationMin: 90,
  stepMin: 30,
  basePrice: 42000,
  pricingRules: [],
  ...overrides,
});
const FRIDAY = '2027-01-15';
const SATURDAY = '2027-01-16';
const longAgo = new Date('2026-01-01T00:00:00Z');

const slots = (overrides: Partial<SlotQuery>) =>
  calculateSlots({
    calendar: lisbon(),
    service: service(),
    resourceIds: ['court-1'],
    from: FRIDAY,
    to: FRIDAY,
    busy: [],
    now: longAgo,
    ...overrides,
  });
const starts = (list: { start: Date }[], tz = 'Europe/Lisbon') =>
  list.map((s) => formatInstant(s.start, tz).slice(11, 16));

test('weekdays are ISO: Monday 1, Sunday 7', () => {
  expect(isoWeekday('2027-01-11')).toBe(1);
  expect(isoWeekday('2027-01-17')).toBe(7);
});

describe('slot grid', () => {
  test('a 90-minute service on a 30-minute step fits inside the hours', () => {
    expect(starts(slots({ calendar: lisbon('08:00', '11:00') }))).toEqual([
      '08:00',
      '08:30',
      '09:00',
      '09:30',
    ]);
  });

  test('split opening hours', () => {
    const calendar: Calendar = {
      ...lisbon(),
      openingHours: [
        { weekday: 5, start: h('07:00'), end: h('09:00') },
        { weekday: 5, start: h('17:00'), end: h('19:00') },
      ],
    };
    const list = slots({ calendar, service: service({ durationMin: 60, stepMin: 60 }) });
    expect(starts(list)).toEqual(['07:00', '08:00', '17:00', '18:00']);
  });

  test('a closed weekday has no slots', () => {
    const calendar = {
      ...lisbon(),
      openingHours: every('08:00', '22:00').filter((d) => d.weekday !== 5),
    };
    expect(slots({ calendar })).toEqual([]);
  });

  test('slots are ordered by start, then by resource order', () => {
    const list = slots({ calendar: lisbon('08:00', '09:30'), resourceIds: ['b', 'a'] });
    expect(list.map((s) => s.resourceId)).toEqual(['b', 'a']);
  });

  test('every slot carries the venue offset and lasts the duration', () => {
    const [first] = slots({});
    expect(formatInstant(first!.start, 'Europe/Lisbon')).toBe('2027-01-15T08:00:00+00:00');
    expect(first!.end.getTime() - first!.start.getTime()).toBe(90 * 60_000);
  });
});

describe('exceptions', () => {
  test('a venue closure removes the day', () => {
    const calendar: Calendar = {
      ...lisbon(),
      exceptions: [{ resourceId: null, date: FRIDAY, closed: true, intervals: [] }],
    };
    expect(slots({ calendar, resourceIds: ['court-1', 'court-2'] })).toEqual([]);
  });

  test('special hours for one court leave the others alone', () => {
    const calendar: Calendar = {
      ...lisbon(),
      exceptions: [
        {
          resourceId: 'court-2',
          date: FRIDAY,
          closed: false,
          intervals: [{ start: h('12:00'), end: h('14:00') }],
        },
      ],
    };
    const list = slots({
      calendar,
      resourceIds: ['court-1', 'court-2'],
      service: service({ durationMin: 60, stepMin: 60 }),
    });
    expect(starts(list.filter((s) => s.resourceId === 'court-2'))).toEqual(['12:00', '13:00']);
    expect(list.filter((s) => s.resourceId === 'court-1')).toHaveLength(14);
  });

  test('a court closure closes only that court', () => {
    const calendar: Calendar = {
      ...lisbon(),
      exceptions: [{ resourceId: 'court-2', date: FRIDAY, closed: true, intervals: [] }],
    };
    const list = slots({ calendar, resourceIds: ['court-1', 'court-2'] });
    expect(new Set(list.map((s) => s.resourceId))).toEqual(new Set(['court-1']));
  });

  test('venue special hours replace the regular ones', () => {
    const calendar: Calendar = {
      ...lisbon(),
      exceptions: [
        {
          resourceId: null,
          date: FRIDAY,
          closed: false,
          intervals: [{ start: h('10:00'), end: h('12:00') }],
        },
      ],
    };
    expect(starts(slots({ calendar, service: service({ durationMin: 60, stepMin: 60 }) }))).toEqual(
      ['10:00', '11:00'],
    );
  });

  test('a venue closure wins over special hours for a court', () => {
    const calendar: Calendar = {
      ...lisbon(),
      exceptions: [
        { resourceId: null, date: FRIDAY, closed: true, intervals: [] },
        {
          resourceId: 'court-1',
          date: FRIDAY,
          closed: false,
          intervals: [{ start: h('12:00'), end: h('14:00') }],
        },
      ],
    };
    expect(slots({ calendar })).toEqual([]);
  });
});

test('no slot starts at or before now', () => {
  const now = new Date(`${FRIDAY}T10:15:00Z`);
  const list = slots({ now, service: service({ durationMin: 60, stepMin: 15 }) });
  expect(starts(list)[0]).toBe('10:30');
  // Exactly now is also left out.
  const atTen = slots({
    now: new Date(`${FRIDAY}T10:00:00Z`),
    service: service({ durationMin: 60, stepMin: 60 }),
  });
  expect(starts(atTen)[0]).toBe('11:00');
});

describe('DST in Europe/Warsaw', () => {
  const warsaw: Calendar = {
    timeZone: 'Europe/Warsaw',
    openingHours: every('00:00', '24:00'),
    exceptions: [],
  };
  const hourly = service({ durationMin: 60, stepMin: 60 });
  const day = (date: string) =>
    calculateSlots({
      calendar: warsaw,
      service: hourly,
      resourceIds: ['court-1'],
      from: date,
      to: date,
      busy: [],
      now: longAgo,
    }).map((s) => formatInstant(s.start, 'Europe/Warsaw').slice(11));

  test('spring forward: 23 slots, no local 02:xx, 01:00+01:00 is followed by 03:00+02:00', () => {
    const list = day('2027-03-28');
    expect(list).toHaveLength(23);
    expect(list.some((s) => s.startsWith('02:'))).toBe(false);
    const i = list.indexOf('01:00:00+01:00');
    expect(list[i + 1]).toBe('03:00:00+02:00');
  });

  test('fall back: 25 slots, local 02:00 twice with different offsets', () => {
    const list = day('2027-10-31');
    expect(list).toHaveLength(25);
    expect(list.filter((s) => s.startsWith('02:00'))).toEqual(['02:00:00+02:00', '02:00:00+01:00']);
  });
});

describe('busy time', () => {
  const at = (time: string) => new Date(`${FRIDAY}T${time}:00Z`);
  const booking = (overrides: Partial<BusyInterval> = {}): BusyInterval => ({
    resourceId: 'court-1',
    start: at('18:00'),
    end: at('19:30'),
    status: 'confirmed',
    holdExpiresAt: null,
    ...overrides,
  });
  const court1Starts = (busy: BusyInterval[], now = longAgo) =>
    starts(
      slots({ busy, now, resourceIds: ['court-1', 'court-2'] }).filter(
        (s) => s.resourceId === 'court-1',
      ),
    );

  test('a confirmed booking blocks overlapping slots, touching slots stay, other courts unaffected', () => {
    const list = slots({ busy: [booking()], resourceIds: ['court-1', 'court-2'] });
    const court1 = starts(list.filter((s) => s.resourceId === 'court-1'));
    expect(court1).toContain('16:30');
    expect(court1).toContain('19:30');
    for (const blocked of ['17:00', '17:30', '18:00', '18:30', '19:00'])
      expect(court1).not.toContain(blocked);
    expect(starts(list.filter((s) => s.resourceId === 'court-2'))).toContain('18:00');
  });

  test('a live hold blocks, an expired hold does not', () => {
    const now = new Date(`${FRIDAY}T09:00:00Z`);
    const live = booking({ status: 'held', holdExpiresAt: new Date(now.getTime() + 60_000) });
    const expired = booking({ status: 'held', holdExpiresAt: new Date(now.getTime() - 60_000) });
    expect(court1Starts([live], now)).not.toContain('18:00');
    expect(court1Starts([expired], now)).toContain('18:00');
  });

  test.each(['cancelled', 'expired'] as const)('a %s booking does not block', (status) => {
    expect(court1Starts([booking({ status })])).toContain('18:00');
  });
});

describe('price', () => {
  const peak = service({
    pricingRules: [{ weekdays: [1, 2, 3, 4, 5], start: h('18:00'), end: h('22:00'), price: 60000 }],
  });
  const priceAt = (date: string, start: string, end: string, svc = peak, tz = 'Europe/Lisbon') =>
    slotPrice(svc, Date.parse(`${date}T${start}:00Z`), Date.parse(`${date}T${end}:00Z`), tz);

  test.each([
    ['entirely off-peak', '16:00', '17:30', 42000],
    ['crossing into peak', '17:30', '19:00', 54000],
    ['starting at the rule start', '18:00', '19:30', 60000],
    ['ending at the rule end', '20:30', '22:00', 60000],
    ['crossing out of peak', '21:00', '22:30', 54000],
  ])('a weekday slot %s', (_name, start, end, expected) => {
    expect(priceAt(FRIDAY, start, end)).toBe(expected);
  });

  test('a weekend slot without the rule costs the base price', () => {
    expect(priceAt(SATURDAY, '18:00', '19:30')).toBe(42000);
  });

  test('the sum is rounded once, half up', () => {
    const svc = service({
      basePrice: 1000,
      pricingRules: [{ weekdays: [5], start: h('18:00'), end: h('22:00'), price: 2000 }],
    });
    // 10 min at 1000/90 + 80 min at 2000/90 = 1888.9
    expect(priceAt(FRIDAY, '17:50', '19:20', svc)).toBe(1889);
    const half = service({
      durationMin: 60,
      basePrice: 1,
      pricingRules: [{ weekdays: [5], start: h('18:00'), end: h('22:00'), price: 2 }],
    });
    // 30 × 1/60 + 30 × 2/60 = 1.5
    expect(priceAt(FRIDAY, '17:30', '18:30', half)).toBe(2);
  });

  test('a slot crossing the spring-forward jump is priced by local time', () => {
    // Sunday 2027-03-28, Warsaw: 01:30+01:00 to 03:30+02:00 is 60 elapsed minutes.
    const svc = service({
      durationMin: 60,
      basePrice: 6000,
      pricingRules: [{ weekdays: [7], start: h('02:00'), end: h('04:00'), price: 12000 }],
    });
    const start = Date.parse('2027-03-28T00:30:00Z');
    // 30 minutes before the jump at base, 30 minutes after it (local 03:00–03:30) at peak.
    expect(slotPrice(svc, start, start + 3_600_000, 'Europe/Warsaw')).toBe(9000);
  });

  test('every generated slot has its price', () => {
    const list = slots({ service: peak });
    const at1730 = list.find((s) => s.start.toISOString() === `${FRIDAY}T17:30:00.000Z`);
    expect(at1730?.price).toBe(54000);
  });
});
