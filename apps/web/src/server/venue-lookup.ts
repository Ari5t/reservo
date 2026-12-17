import { getVenue, type Venue } from './data';

/** The venue of a booking, or null when it is gone (archived venues answer 404). */
export async function venueOf(venueId: string): Promise<Venue | null> {
  const outcome = await getVenue(venueId);
  if (outcome.kind === 'ok') return outcome.data;
  if (outcome.kind === 'not-found') return null;
  throw new Error('The gateway is unavailable');
}
