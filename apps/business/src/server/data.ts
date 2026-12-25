import type { paths } from '@reservo/api-client';
import { unwrap } from '@reservo/web-session/server';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { z } from 'zod';
import { callGateway } from './gateway';

type Json<P extends keyof paths, M extends keyof paths[P], S extends number> = paths[P][M] extends {
  responses: Record<S, { content: { 'application/json': infer B } }>;
}
  ? B
  : never;

export type Venue = Json<'/owner/venues/{venueId}', 'get', 200>;
export type Court = Venue['resources'][number];
export type Service = Venue['services'][number];
export type Booking = Json<'/owner/venues/{venueId}/bookings', 'get', 200>['items'][number];

export const listVenues = () => callGateway((api) => api.GET('/owner/venues'));

export const getEmbedOrigins = (venueId: string) =>
  callGateway((api) => api.GET('/venues/{venueId}/embed', { params: { path: { venueId } } }));

export const getStats = (days: '7' | '30' | '90') =>
  callGateway((api) => api.GET('/owner/stats', { params: { query: { days } } }));

/** Everything about a venue but its bookings; deduplicated for the length of one render. */
export const getVenue = cache((venueId: string) =>
  callGateway((api) => api.GET('/owner/venues/{venueId}', { params: { path: { venueId } } })),
);

/** The venue of a page. A malformed id or someone else's venue is the not-found page. */
export async function venueOf(venueId: string, path = `/venues/${venueId}`): Promise<Venue> {
  if (!z.guid().safeParse(venueId).success) notFound();
  return unwrap(await getVenue(venueId), path);
}

/** A venue's bookings that start at or after `from`, 20 a page. */
export const listVenueBookings = (venueId: string, from: string, cursor: string | undefined) =>
  callGateway((api) =>
    api.GET('/owner/venues/{venueId}/bookings', {
      params: { path: { venueId }, query: { from, ...(cursor && { cursor }) } },
    }),
  );
