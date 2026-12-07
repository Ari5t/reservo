import { CalendarDateTime, fromAbsolute, parseDate, toZoned } from '@internationalized/date';

/** A local time window in minutes after midnight, `end` up to 1440. */
export interface MinuteInterval {
  start: number;
  end: number;
}

export interface Calendar {
  timeZone: string;
  /** ISO weekday 1 = Monday … 7 = Sunday. */
  openingHours: readonly ({ weekday: number } & MinuteInterval)[];
  exceptions: readonly {
    /** `null`: the whole venue. */
    resourceId: string | null;
    /** Local date `YYYY-MM-DD`. */
    date: string;
    closed: boolean;
    intervals: readonly MinuteInterval[];
  }[];
}

export interface PricingRule extends MinuteInterval {
  weekdays: readonly number[];
  /** Minor units for the full duration. */
  price: number;
}

export interface ServiceSpec {
  durationMin: number;
  stepMin: number;
  /** Minor units for the full duration. */
  basePrice: number;
  pricingRules: readonly PricingRule[];
}

export interface BusyInterval {
  resourceId: string;
  start: Date;
  end: Date;
  status: 'held' | 'confirmed' | 'cancelled' | 'expired';
  holdExpiresAt: Date | null;
}

export interface Slot {
  resourceId: string;
  start: Date;
  end: Date;
  price: number;
}

export interface SlotQuery {
  calendar: Calendar;
  service: ServiceSpec;
  /** Resources to list, in display order. */
  resourceIds: readonly string[];
  /** Local dates, inclusive. */
  from: string;
  to: string;
  busy: readonly BusyInterval[];
  now: Date;
}

const MINUTE = 60_000;
const DAY = 1440 * MINUTE;

/** ISO weekday of a local date `YYYY-MM-DD`. */
export function isoWeekday(date: string): number {
  return ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
}

/** Opening intervals of one resource on one local date. A venue-wide closure always wins. */
export function openingIntervals(
  calendar: Calendar,
  date: string,
  resourceId: string,
): readonly MinuteInterval[] {
  const venueException = calendar.exceptions.find((e) => e.date === date && e.resourceId === null);
  if (venueException?.closed) return [];
  const resourceException = calendar.exceptions.find(
    (e) => e.date === date && e.resourceId === resourceId,
  );
  if (resourceException) return resourceException.closed ? [] : resourceException.intervals;
  if (venueException) return venueException.intervals;
  const weekday = isoWeekday(date);
  return calendar.openingHours.filter((h) => h.weekday === weekday);
}

/**
 * The instant of a local wall-clock time. A time skipped by a DST jump moves forward;
 * a repeated time takes its first occurrence. `1440` is midnight at the end of the day.
 */
export function localInstant(date: string, minutes: number, timeZone: string): number {
  const day = parseDate(date).add({ days: Math.floor(minutes / 1440) });
  const rest = minutes % 1440;
  const local = new CalendarDateTime(
    day.year,
    day.month,
    day.day,
    Math.floor(rest / 60),
    rest % 60,
  );
  return toZoned(local, timeZone, 'compatible').toDate().getTime();
}

/** UTC offset of a time zone at an instant, in ms. */
const offsetAt = (instant: number, timeZone: string) => fromAbsolute(instant, timeZone).offset;

/** ISO 8601 with the venue's offset at that instant, e.g. `2027-03-28T03:00:00+02:00`. */
export function formatInstant(instant: Date, timeZone: string): string {
  return fromAbsolute(instant.getTime(), timeZone)
    .toString()
    .replace(/\[.*\]$/, '');
}

/** Whether a booking blocks its time at `now`: confirmed, or held with a live hold. */
export const isBusy = (b: BusyInterval, now: Date) =>
  b.status === 'confirmed' ||
  (b.status === 'held' && b.holdExpiresAt !== null && b.holdExpiresAt > now);

/**
 * Price of a slot: every minute costs the price in force at its local time divided by the
 * duration; the sum is rounded once, half up, to a whole minor unit.
 */
export function slotPrice(
  service: ServiceSpec,
  start: number,
  end: number,
  timeZone: string,
): number {
  const minutes = Math.round((end - start) / MINUTE);
  const startOffset = offsetAt(start, timeZone);
  // Offsets change only at DST jumps; per-minute lookups are needed only for a slot crossing one.
  const crossesJump = offsetAt(end, timeZone) !== startOffset;
  let sum = 0;
  // shortcut: one lookup per minute (~90 per slot); switch to rule-boundary segments if profiling shows it
  for (let m = 0; m < minutes; m += 1) {
    const instant = start + m * MINUTE;
    const local = instant + (crossesJump ? offsetAt(instant, timeZone) : startOffset);
    const day = Math.floor(local / DAY);
    const weekday = ((((day + 3) % 7) + 7) % 7) + 1; // 1970-01-01 was a Thursday
    const minute = Math.floor((local - day * DAY) / MINUTE);
    const rule = service.pricingRules.find(
      (r) => r.weekdays.includes(weekday) && r.start <= minute && minute < r.end,
    );
    sum += rule ? rule.price : service.basePrice;
  }
  // Half-up rounding of sum / minutes in integers: no floating-point error.
  return Math.floor((2 * sum + minutes) / (2 * minutes));
}

/** Free slots of a service, ordered by start time and then by resource. */
export function calculateSlots(query: SlotQuery): Slot[] {
  const { calendar, service, resourceIds, now } = query;
  const tz = calendar.timeZone;
  const duration = service.durationMin * MINUTE;
  const step = service.stepMin * MINUTE;
  const busy = query.busy.filter((b) => isBusy(b, now));
  const slots: (Slot & { order: number })[] = [];
  for (
    let date = parseDate(query.from);
    date.compare(parseDate(query.to)) <= 0;
    date = date.add({ days: 1 })
  ) {
    const day = date.toString();
    resourceIds.forEach((resourceId, order) => {
      const taken = busy.filter((b) => b.resourceId === resourceId);
      for (const interval of openingIntervals(calendar, day, resourceId)) {
        const open = localInstant(day, interval.start, tz);
        const close = localInstant(day, interval.end, tz);
        for (let start = open; start + duration <= close; start += step) {
          const end = start + duration;
          if (start <= now.getTime()) continue;
          // Half-open intervals: touching a booking is fine.
          if (taken.some((b) => start < b.end.getTime() && b.start.getTime() < end)) continue;
          slots.push({
            resourceId,
            start: new Date(start),
            end: new Date(end),
            price: slotPrice(service, start, end, tz),
            order,
          });
        }
      }
    });
  }
  return slots
    .sort((a, b) => a.start.getTime() - b.start.getTime() || a.order - b.order)
    .map(({ order: _order, ...slot }) => slot);
}
