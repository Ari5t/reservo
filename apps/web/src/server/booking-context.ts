import { formatDate, formatMoney, formatTime } from '../lib/format';
import type { BookingNext } from '../lib/next-path';
import { getAvailability, getVenue } from './data';

export interface BookingContext {
  venue: string;
  category: string;
  court: string;
  date: string;
  time: string;
  price: string;
}

/**
 * The chosen slot of a venue page, formatted for the sign-in panel. Any failure (unknown or
 * archived venue, slot gone, gateway down) is `undefined`: sign-in works without the context.
 */
export async function bookingContext(choice: BookingNext): Promise<BookingContext | undefined> {
  const venue = await getVenue(choice.venueId);
  if (venue.kind !== 'ok' || venue.data.archivedAt) return undefined;
  const availability = await getAvailability(choice.venueId, {
    serviceId: choice.service,
    resourceId: choice.court,
    date: choice.date,
  });
  if (availability.kind !== 'ok') return undefined;
  const slot = availability.data.slots.find((s) => s.start === choice.slot);
  const court = venue.data.resources.find((r) => r.id === choice.court);
  if (!slot || !court) return undefined;
  const zone = venue.data.timeZone;
  return {
    venue: venue.data.name,
    category: venue.data.category,
    court: court.name,
    date: formatDate(slot.start, zone),
    time: `${formatTime(slot.start, zone)}–${formatTime(slot.end, zone)}`,
    price: formatMoney(slot.price, availability.data.currency),
  };
}
