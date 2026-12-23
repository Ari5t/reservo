/** An interval as the two time fields hold it. */
export interface Interval {
  start: string;
  end: string;
}
/** Seven days of intervals, Monday first. */
export type Week = Interval[][];

export interface Hours extends Interval {
  weekday: number;
}

export type DayError = 'time' | 'order' | 'overlap';

/** A time field cannot say `24:00`, so `00:00` as an end means midnight at the end of the day. */
export const endTime = (field: string): string => (field === '00:00' ? '24:00' : field);

const endField = (time: string): string => (time === '24:00' ? '00:00' : time);

export const toWeek = (hours: Hours[]): Week =>
  [1, 2, 3, 4, 5, 6, 7].map((day) =>
    hours
      .filter((h) => h.weekday === day)
      .sort((a, b) => a.start.localeCompare(b.start))
      .map((h) => ({ start: h.start, end: endField(h.end) })),
  );

export const fromWeek = (week: Week): Hours[] =>
  week.flatMap((intervals, index) =>
    intervals.map((i) => ({ weekday: index + 1, start: i.start, end: endTime(i.end) })),
  );

/**
 * The refusals of `openingHoursDto` by weekday: an issue points at an interval
 * (`hours.3.end`), or names the day whose intervals overlap.
 */
export function weekErrors(
  issues: { path: PropertyKey[]; message: string; code?: string }[],
  hours: Hours[],
): Record<number, DayError> {
  const errors: Record<number, DayError> = {};
  for (const { path, message, code } of issues) {
    const index = path[1];
    const day =
      typeof index === 'number' ? hours[index]?.weekday : Number(/weekday (\d)/.exec(message)?.[1]);
    if (!day) continue;
    errors[day] ??=
      typeof index !== 'number' ? 'overlap' : code === 'invalid_format' ? 'time' : 'order';
  }
  return errors;
}
