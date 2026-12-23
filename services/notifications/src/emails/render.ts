import type { BookingCancelledV1 } from '@reservo/contracts';

export type EmailKind = 'confirmed' | 'cancelled';

export interface BookingFacts {
  bookingId: string;
  startsAt: string;
  endsAt: string;
  /** Only on a cancellation by a person. */
  cancelledBy?: BookingCancelledV1['data']['cancelledBy'];
  reason?: string;
}

/** What Catalog knows about the venue; `null` when it no longer answers for it. */
export interface Venue {
  name: string;
  timeZone: string;
}

/** How the text names a canceller other than the client, who needs no telling. */
const CANCELLED_BY = { owner: 'the venue', staff: 'Reservo' } as const;

const SUBJECTS: Record<EmailKind, string> = {
  confirmed: 'Booking confirmed',
  cancelled: 'Booking cancelled',
};

/** `Fri 15 Jan 2027, 18:00–19:00 Europe/Lisbon`; the end shows time only, so a booking past midnight reads loosely. */
export function formatPeriod(startsAt: string, endsAt: string, timeZone: string): string {
  const part = (options: Intl.DateTimeFormatOptions, at: string) =>
    new Intl.DateTimeFormat('en-GB', { timeZone, ...options }).formatToParts(new Date(at));
  const get = (parts: Intl.DateTimeFormatPart[], type: string) =>
    parts.find((p) => p.type === type)?.value ?? '';
  const day = part({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }, startsAt);
  const time = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;
  const clock = (at: string) => {
    const parts = part(time, at);
    return `${get(parts, 'hour')}:${get(parts, 'minute')}`;
  };
  return (
    `${get(day, 'weekday')} ${get(day, 'day')} ${get(day, 'month')} ${get(day, 'year')}, ` +
    `${clock(startsAt)}–${clock(endsAt)} ${timeZone}`
  );
}

export function render(
  kind: EmailKind,
  booking: BookingFacts,
  venue: Venue | null,
): { subject: string; body: string } {
  const verb = kind === 'confirmed' ? 'is confirmed' : 'was cancelled';
  const at = venue ? ` at ${venue.name}` : '';
  const when = formatPeriod(booking.startsAt, booking.endsAt, venue?.timeZone ?? 'UTC');
  const by =
    kind === 'cancelled' && booking.cancelledBy && booking.cancelledBy !== 'client'
      ? CANCELLED_BY[booking.cancelledBy]
      : undefined;
  // Notifications does not know whether the client had paid, so the refund line is conditional.
  const why = by
    ? `\nReason: ${booking.reason ?? 'not given'}\nIf you have paid, the full amount will be refunded.\n`
    : '';
  return {
    subject: SUBJECTS[kind],
    body: `Your booking${at} ${verb}${by ? ` by ${by}` : ''}.\n\nWhen: ${when}\nBooking: ${booking.bookingId}\n${why}`,
  };
}
