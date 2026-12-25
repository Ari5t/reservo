import type { paths } from '@reservo/api-client';
import type { VenueStatus } from '@reservo/contracts';
import { cache } from 'react';
import { callGateway } from './gateway';

type Json<P extends keyof paths, M extends keyof paths[P], S extends number> = paths[P][M] extends {
  responses: Record<S, { content: { 'application/json': infer B } }>;
}
  ? B
  : never;

export type Venue = Json<'/admin/venues/{venueId}', 'get', 200>;
export type VenueList = Json<'/admin/venues', 'get', 200>;
export type UserList = Json<'/admin/users', 'get', 200>;
export type StaffList = Json<'/admin/staff', 'get', 200>;
export type Booking = Json<'/admin/venues/{venueId}/bookings', 'get', 200>['items'][number];
export type AccountRole = UserList['items'][number]['role'];

export const listVenues = (status: VenueStatus | undefined, cursor: string | undefined) =>
  callGateway((api) =>
    api.GET('/admin/venues', {
      params: { query: { ...(status && { status }), ...(cursor && { cursor }) } },
    }),
  );

/** Deduplicated for the length of one render. */
export const getVenue = cache((venueId: string) =>
  callGateway((api) => api.GET('/admin/venues/{venueId}', { params: { path: { venueId } } })),
);

/** A venue's upcoming bookings, 20 a page. */
export const listVenueBookings = (venueId: string, cursor: string | undefined) =>
  callGateway((api) =>
    api.GET('/admin/venues/{venueId}/bookings', {
      params: { path: { venueId }, query: { ...(cursor && { cursor }) } },
    }),
  );

export const listUsers = (query: {
  email?: string | undefined;
  role?: AccountRole | undefined;
  id?: string | undefined;
  cursor?: string | undefined;
}) =>
  callGateway((api) =>
    api.GET('/admin/users', {
      params: {
        query: {
          ...(query.email && { email: query.email }),
          ...(query.role && { role: query.role }),
          ...(query.id && { id: query.id }),
          ...(query.cursor && { cursor: query.cursor }),
        },
      },
    }),
  );

export type PlatformStats = Json<'/admin/stats', 'get', 200>;

export const getStats = (days: '7' | '30' | '90') =>
  callGateway((api) => api.GET('/admin/stats', { params: { query: { days } } }));

export const listStaff = () => callGateway((api) => api.GET('/admin/staff'));
