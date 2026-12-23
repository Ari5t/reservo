import { openingHoursDto } from '@reservo/contracts';
import { fromWeek, toWeek, weekErrors, type Week } from './hours';

const empty = (): Week => [[], [], [], [], [], [], []];

const errorsOf = (week: Week) => {
  const hours = fromWeek(week);
  const result = openingHoursDto.safeParse({ hours });
  return result.success ? {} : weekErrors(result.error.issues, hours);
};

describe('toWeek and fromWeek', () => {
  it('puts intervals on their days in order, midnight as 00:00 in the fields', () => {
    const week = toWeek([
      { weekday: 1, start: '15:00', end: '24:00' },
      { weekday: 1, start: '07:00', end: '12:00' },
      { weekday: 7, start: '09:00', end: '10:00' },
    ]);
    expect(week[0]).toEqual([
      { start: '07:00', end: '12:00' },
      { start: '15:00', end: '00:00' },
    ]);
    expect(week[1]).toEqual([]);
    expect(fromWeek(week)).toEqual([
      { weekday: 1, start: '07:00', end: '12:00' },
      { weekday: 1, start: '15:00', end: '24:00' },
      { weekday: 7, start: '09:00', end: '10:00' },
    ]);
  });
});

describe('weekErrors', () => {
  it('names the weekday of overlapping, reversed and incomplete intervals', () => {
    const week = empty();
    week[1] = [
      { start: '08:00', end: '14:00' },
      { start: '13:00', end: '20:00' },
    ];
    expect(errorsOf(week)).toEqual({ 2: 'overlap' });
    week[1] = [{ start: '14:00', end: '08:00' }];
    week[4] = [{ start: '08:00', end: '' }];
    expect(errorsOf(week)).toEqual({ 2: 'order', 5: 'time' });
  });

  it('accepts a day that ends at midnight', () => {
    const week = empty();
    week[0] = [{ start: '15:00', end: '00:00' }];
    expect(errorsOf(week)).toEqual({});
  });
});
