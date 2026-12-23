import type { UserRole } from '@reservo/contracts';
import { safeNext } from '@reservo/web-session';

/** Where a person lands after signing in without a `next`: owners work in the dashboard. */
export function homeFor(role: UserRole | undefined): string {
  return role === 'owner' ? '/dashboard' : '/';
}

export interface BookingNext {
  venueId: string;
  service: string;
  court: string;
  date: string;
  slot: string;
}

const VENUE_PATH = /^\/venues\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** The slot choice in a venue page `next`, or undefined when it is anything else. */
export function parseBookingNext(next: string | null | undefined): BookingNext | undefined {
  if (!next || safeNext(next) !== next) return undefined;
  const url = new URL(next, 'http://site.invalid');
  const venueId = VENUE_PATH.exec(url.pathname)?.[1];
  const [service, court, date, slot] = ['service', 'court', 'date', 'slot'].map((k) =>
    url.searchParams.get(k),
  );
  if (!venueId || !service || !court || !date || !slot) return undefined;
  return { venueId, service, court, date, slot };
}
