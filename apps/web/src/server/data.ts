import type { paths } from '@reservo/api-client';
import { cache } from 'react';
import { callGateway } from './gateway';

type Json<P extends keyof paths, M extends keyof paths[P], S extends number> = paths[P][M] extends {
  responses: Record<S, { content: { 'application/json': infer B } }>;
}
  ? B
  : never;

export type Venue = Json<'/venues/{venueId}', 'get', 200>;
export type VenueList = Json<'/venues', 'get', 200>;
export type VenueSummary = VenueList['items'][number];
export type Availability = Json<'/venues/{venueId}/availability', 'get', 200>;
export type OwnerVenue = Json<'/owner/venues/{venueId}', 'get', 200>;
export type OwnerVenueList = Json<'/owner/venues', 'get', 200>;
export type Booking = Json<'/bookings/{id}', 'get', 200>;
export type BookingList = Json<'/bookings', 'get', 200>;
export type Payment = Json<'/payments', 'get', 200>;

/** Deduplicated for the length of one render. */
export const getVenue = cache((venueId: string) =>
  callGateway((api) => api.GET('/venues/{venueId}', { params: { path: { venueId } } })),
);

export const getBooking = cache((id: string) =>
  callGateway((api) => api.GET('/bookings/{id}', { params: { path: { id } } })),
);

export const listVenues = (query: { category?: string | undefined; cursor?: string | undefined }) =>
  callGateway((api) =>
    api.GET('/venues', {
      params: {
        query: {
          limit: '12',
          ...(query.category && { category: query.category }),
          ...(query.cursor && { cursor: query.cursor }),
        },
      },
    }),
  );

export const listOwnerVenues = () => callGateway((api) => api.GET('/owner/venues'));

export const getOwnerVenue = cache((venueId: string) =>
  callGateway((api) => api.GET('/owner/venues/{venueId}', { params: { path: { venueId } } })),
);

/** A venue's bookings that start at or after `from`, 20 a page. */
export const listVenueBookings = (venueId: string, from: string, cursor: string | undefined) =>
  callGateway((api) =>
    api.GET('/owner/venues/{venueId}/bookings', {
      params: { path: { venueId }, query: { from, ...(cursor && { cursor }) } },
    }),
  );

export const listBookings = (cursor: string | undefined) =>
  callGateway((api) =>
    api.GET('/bookings', { params: { query: { limit: '10', ...(cursor && { cursor }) } } }),
  );

export const getAvailability = (
  venueId: string,
  query: { serviceId: string; resourceId: string; date: string },
) =>
  callGateway((api) =>
    api.GET('/venues/{venueId}/availability', {
      params: {
        path: { venueId },
        query: {
          serviceId: query.serviceId,
          resourceId: query.resourceId,
          from: query.date,
          to: query.date,
        },
      },
    }),
  );

export const getPayment = (bookingId: string) =>
  callGateway((api) => api.GET('/payments', { params: { query: { bookingId } } }));
