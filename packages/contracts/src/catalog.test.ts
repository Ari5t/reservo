import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import {
  adminVenueListQuery,
  availabilityQuery,
  exceptionCreateDto,
  fromMinutes,
  openingHoursDto,
  pricingRuleCreateDto,
  resourceCreateDto,
  serviceCreateDto,
  toMinutes,
  venueCreateDto,
  venueListQuery,
  venueReasonDto,
  venueUpdateDto,
} from './index.js';

const issuePaths = (schema: z.ZodType, value: unknown) => {
  const result = schema.safeParse(value);
  return result.success ? [] : result.error.issues.map((i) => i.path.join('.'));
};

const venue = { name: 'Padel Club', category: 'padel', timeZone: 'Europe/Lisbon', currency: 'EUR' };
const service = {
  name: 'Padel 90',
  durationMinutes: 90,
  capacity: 4,
  basePrice: 42000,
  resourceIds: [randomUUID()],
};

describe('venue', () => {
  test('valid venue gets empty attributes by default', () => {
    expect(venueCreateDto.parse(venue).attributes).toEqual({});
  });

  test.each(['Mars/Olympus', '+01:00', 'europe lisbon'])('time zone %s is rejected', (tz) => {
    expect(issuePaths(venueCreateDto, { ...venue, timeZone: tz })).toEqual(['timeZone']);
  });

  test('currency must be ISO 4217', () => {
    expect(issuePaths(venueCreateDto, { ...venue, currency: 'XYZ1' })).toEqual(['currency']);
  });

  test('unknown fields are rejected', () => {
    expect(venueCreateDto.safeParse({ ...venue, ownerId: randomUUID() }).success).toBe(false);
  });

  test('an empty update is rejected', () => {
    expect(venueUpdateDto.safeParse({}).success).toBe(false);
    expect(venueUpdateDto.safeParse({ name: 'New' }).success).toBe(true);
  });
});

test('resource attributes are kept as sent', () => {
  const attrs = { surface: 'artificial-grass', indoor: true, lights: { lux: 500 } };
  expect(resourceCreateDto.parse({ name: 'Court 1', attributes: attrs }).attributes).toEqual(attrs);
});

describe('service', () => {
  test('step defaults to 30 minutes', () => {
    expect(serviceCreateDto.parse(service).stepMinutes).toBe(30);
  });

  test('a decimal price is rejected naming basePrice', () => {
    expect(issuePaths(serviceCreateDto, { ...service, basePrice: 420.5 })).toEqual(['basePrice']);
  });

  test.each([4, 1441, 30.5])('duration %s is rejected', (durationMinutes) => {
    expect(issuePaths(serviceCreateDto, { ...service, durationMinutes })).toEqual([
      'durationMinutes',
    ]);
  });

  test('duplicate resource ids are rejected', () => {
    const id = randomUUID();
    expect(serviceCreateDto.safeParse({ ...service, resourceIds: [id, id] }).success).toBe(false);
  });
});

describe('opening hours', () => {
  test('a split day is accepted, 24:00 included', () => {
    const hours = [
      { weekday: 1, start: '07:00', end: '12:00' },
      { weekday: 1, start: '15:00', end: '24:00' },
    ];
    expect(openingHoursDto.parse({ hours }).hours).toEqual(hours);
  });

  test('overlapping intervals on one day are rejected', () => {
    const hours = [
      { weekday: 2, start: '08:00', end: '14:00' },
      { weekday: 2, start: '13:00', end: '20:00' },
    ];
    expect(openingHoursDto.safeParse({ hours }).success).toBe(false);
  });

  test('the same interval on different days is fine', () => {
    const hours = [
      { weekday: 2, start: '08:00', end: '14:00' },
      { weekday: 3, start: '08:00', end: '14:00' },
    ];
    expect(openingHoursDto.safeParse({ hours }).success).toBe(true);
  });

  test.each([
    ['past midnight', '18:00', '02:00'],
    ['empty', '10:00', '10:00'],
    ['bad time', '25:00', '26:00'],
  ])('%s interval is rejected', (_name, start, end) => {
    expect(openingHoursDto.safeParse({ hours: [{ weekday: 5, start, end }] }).success).toBe(false);
  });
});

describe('exception', () => {
  test('a closure has no intervals; special hours need some', () => {
    expect(exceptionCreateDto.safeParse({ date: '2026-12-25', closed: true }).success).toBe(true);
    expect(exceptionCreateDto.safeParse({ date: '2026-12-25', closed: false }).success).toBe(false);
    expect(
      exceptionCreateDto.safeParse({
        date: '2026-12-10',
        resourceId: randomUUID(),
        closed: false,
        intervals: [{ start: '12:00', end: '14:00' }],
      }).success,
    ).toBe(true);
  });

  test('an invalid date is rejected', () => {
    expect(issuePaths(exceptionCreateDto, { date: '2026-02-30', closed: true })).toEqual(['date']);
  });
});

test('pricing rule needs unique weekdays and start before end', () => {
  const rule = { weekdays: [1, 2, 3, 4, 5], start: '18:00', end: '22:00', price: 60000 };
  expect(pricingRuleCreateDto.safeParse(rule).success).toBe(true);
  expect(pricingRuleCreateDto.safeParse({ ...rule, weekdays: [1, 1] }).success).toBe(false);
  expect(pricingRuleCreateDto.safeParse({ ...rule, end: '17:00' }).success).toBe(false);
});

describe('availability query', () => {
  const q = { serviceId: randomUUID(), from: '2027-01-01' };

  test('one day and fourteen days are accepted', () => {
    expect(availabilityQuery.safeParse({ ...q, to: '2027-01-01' }).success).toBe(true);
    expect(availabilityQuery.safeParse({ ...q, to: '2027-01-14' }).success).toBe(true);
  });

  test('fifteen days is rejected naming to', () => {
    expect(issuePaths(availabilityQuery, { ...q, to: '2027-01-15' })).toEqual(['to']);
  });

  test('to before from is rejected naming to', () => {
    expect(issuePaths(availabilityQuery, { ...q, to: '2026-12-31' })).toEqual(['to']);
  });
});

test('list limit is parsed from the query string and capped', () => {
  expect(venueListQuery.parse({ limit: '20' }).limit).toBe(20);
  expect(venueListQuery.safeParse({ limit: '51' }).success).toBe(false);
});

test('times convert to minutes and back', () => {
  expect(toMinutes('24:00')).toBe(1440);
  expect(fromMinutes(1050)).toBe('17:30');
});

describe('moderation', () => {
  test.each(['', '   ', 'x'.repeat(501)])('reason %# is rejected, naming the field', (reason) => {
    expect(issuePaths(venueReasonDto, { reason })).toEqual(['reason']);
  });

  test('the reason is trimmed and may be 500 characters', () => {
    expect(venueReasonDto.parse({ reason: '  No address ' })).toEqual({ reason: 'No address' });
    expect(venueReasonDto.safeParse({ reason: 'x'.repeat(500) }).success).toBe(true);
  });

  test('the staff list filters by a known status only', () => {
    expect(adminVenueListQuery.parse({ status: 'pending' })).toEqual({ status: 'pending' });
    expect(issuePaths(adminVenueListQuery, { status: 'draft' })).toEqual(['status']);
  });

  test.each(['0', '51', 'ten'])('limit %s is rejected', (limit) => {
    expect(issuePaths(adminVenueListQuery, { limit })).toEqual(['limit']);
  });

  test('limit 1 and 50 are allowed', () => {
    expect(adminVenueListQuery.parse({ limit: '1' })).toEqual({ limit: 1 });
    expect(adminVenueListQuery.parse({ limit: '50' })).toEqual({ limit: 50 });
  });
});
