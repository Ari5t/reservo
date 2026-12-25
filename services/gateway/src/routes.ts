import {
  adminUser,
  adminVenueJson,
  adminVenueListJson,
  adminVenueListQuery,
  adminUserList,
  adminUserListQuery,
  changePasswordDto,
  createStaffDto,
  staffAccount,
  staffList,
  availabilityJson,
  bookingCancelDto,
  bookingCreateDto,
  bookingJson,
  bookingListJson,
  bookingListQuery,
  bulkCancelJson,
  ownerBookingListQuery,
  availabilityQuery,
  embedOriginsDto,
  embedOriginsJson,
  exceptionCreateDto,
  exceptionJson,
  loginDto,
  paymentJson,
  paymentQuery,
  logoutDto,
  openingHoursDto,
  ownerStatsJson,
  platformStatsJson,
  staffRoles,
  statsQuery,
  ownerVenueListJson,
  pricingRuleCreateDto,
  pricingRuleJson,
  publicUser,
  refreshDto,
  registerDto,
  resourceCreateDto,
  resourceJson,
  resourceUpdateDto,
  serviceCreateDto,
  serviceJson,
  serviceUpdateDto,
  tokenPair,
  type UserRole,
  userRoles,
  venueCreateDto,
  venueJson,
  venueListJson,
  venueListQuery,
  venueReasonDto,
  venueUpdateDto,
} from '@reservo/contracts';
import type { z } from 'zod';

export type Upstream = 'auth' | 'catalog' | 'booking' | 'payments';
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RouteResponse {
  description: string;
  schema?: z.ZodType;
}

export interface Route {
  method: HttpMethod;
  /** URLPattern pathname syntax, e.g. `/bookings/:id`. Forwarded to the upstream as is. */
  path: string;
  /** A map names the parts of an aggregated answer and the service each comes from. */
  upstream: Upstream | Readonly<Record<string, Upstream>>;
  /** `public`, or the roles allowed (a valid access token is then required). */
  access: 'public' | readonly UserRole[];
  /** Accepts `Idempotency-Key`. Never set on routes whose responses carry credentials. */
  idempotent?: boolean;
  /** Lowercase names of extra request headers forwarded to the upstream, on this route only. */
  forwardHeaders?: readonly string[];
  summary: string;
  tag: string;
  request?: z.ZodType;
  /** Query string schema; documented as query parameters. The upstream validates it. */
  query?: z.ZodType;
  /** Success and route-specific error responses; common errors are added to the document. */
  responses: Record<number, RouteResponse>;
}

export const ALL_ROLES = userRoles;

const OWNER = ['owner'] as const;
const notFound = { description: 'No such venue, or not yours' };
/** An owner-only Catalog route; creates take `Idempotency-Key`. */
const owner = (
  method: HttpMethod,
  path: string,
  summary: string,
  responses: Route['responses'],
  request?: z.ZodType,
): Route => ({
  method,
  path,
  upstream: 'catalog',
  access: OWNER,
  idempotent: method === 'POST' && responses[201] !== undefined,
  summary,
  tag: 'catalog',
  ...(request && { request }),
  responses: { ...responses, 404: notFound },
});

const CLIENT = ['client'] as const;
const bookingNotFound = { description: 'No such booking, or not yours' };

const bookingRoutes: Route[] = [
  {
    method: 'POST',
    path: '/bookings',
    upstream: 'booking',
    access: CLIENT,
    idempotent: true,
    summary: 'Hold a slot for 10 minutes',
    tag: 'booking',
    request: bookingCreateDto,
    responses: {
      201: { description: 'The held booking', schema: bookingJson },
      400: { description: 'Invalid body or missing Idempotency-Key' },
      409: { description: 'The slot is not available (problem type `slot-unavailable`)' },
      422: { description: 'Unknown venue, service or resource' },
      503: { description: 'Availability could not be checked' },
    },
  },
  {
    method: 'GET',
    path: '/bookings',
    upstream: 'booking',
    access: CLIENT,
    summary: "The caller's bookings, newest first",
    tag: 'booking',
    query: bookingListQuery,
    responses: {
      200: { description: 'A page of bookings', schema: bookingListJson },
      400: { description: 'Invalid query' },
    },
  },
  {
    method: 'GET',
    path: '/bookings/:id',
    upstream: 'booking',
    access: CLIENT,
    summary: 'One of your bookings',
    tag: 'booking',
    responses: {
      200: { description: 'The booking', schema: bookingJson },
      404: bookingNotFound,
    },
  },
  {
    method: 'POST',
    path: '/bookings/:id/cancel',
    upstream: 'booking',
    access: CLIENT,
    summary: 'Cancel a held or confirmed booking',
    tag: 'booking',
    responses: {
      200: { description: 'The cancelled booking', schema: bookingJson },
      404: bookingNotFound,
      409: { description: 'The hold already expired' },
    },
  },
  {
    method: 'GET',
    path: '/owner/venues/:venueId/bookings',
    upstream: 'booking',
    access: OWNER,
    summary: "A venue's bookings from a date, by start time",
    tag: 'booking',
    query: ownerBookingListQuery,
    responses: {
      200: { description: 'A page of bookings', schema: bookingListJson },
      400: { description: 'Invalid query' },
      404: notFound,
      503: { description: 'Ownership could not be checked' },
    },
  },
];

const ADMINS = ['superadmin', 'admin'] as const;
const cancelled: Route['responses'] = {
  200: { description: 'The cancelled booking', schema: bookingJson },
  400: { description: 'Invalid reason' },
  404: { description: 'No such booking of this venue' },
  409: { description: 'Problem type `booking-expired` or `booking-started`' },
};

/** Cancellation by the venue or staff, and the staff view of a venue's bookings. */
const venueCancelRoutes: Route[] = [
  {
    method: 'POST',
    path: '/owner/venues/:venueId/bookings/:bookingId/cancel',
    upstream: 'booking',
    access: OWNER,
    summary: 'Cancel a booking of your venue, with a full refund',
    tag: 'booking',
    request: bookingCancelDto,
    responses: { ...cancelled, 503: { description: 'Ownership could not be checked' } },
  },
  {
    method: 'GET',
    path: '/admin/venues/:venueId/bookings',
    upstream: 'booking',
    access: ADMINS,
    summary: "Any venue's bookings from a date, by start time",
    tag: 'admin',
    query: ownerBookingListQuery,
    responses: {
      200: { description: 'A page of bookings', schema: bookingListJson },
      400: { description: 'Invalid query' },
    },
  },
  {
    method: 'POST',
    path: '/admin/venues/:venueId/bookings/:bookingId/cancel',
    upstream: 'booking',
    access: ADMINS,
    summary: 'Cancel a booking of any venue, with a full refund',
    tag: 'admin',
    request: bookingCancelDto,
    responses: cancelled,
  },
  {
    method: 'POST',
    path: '/admin/venues/:venueId/bookings/cancel',
    upstream: 'booking',
    access: ADMINS,
    summary: "Cancel all of a venue's future bookings; safe to repeat",
    tag: 'admin',
    request: bookingCancelDto,
    responses: {
      200: { description: 'How many were cancelled', schema: bulkCancelJson },
      400: { description: 'Invalid reason' },
    },
  },
];

const paymentRoutes: Route[] = [
  {
    method: 'GET',
    path: '/payments',
    upstream: 'payments',
    access: CLIENT,
    summary: 'Your payment for a booking, with the client secret while it is pending',
    tag: 'payments',
    query: paymentQuery,
    responses: {
      200: { description: 'The payment', schema: paymentJson },
      400: { description: 'Missing or invalid bookingId' },
      404: { description: 'Not created yet, or not yours' },
    },
  },
  {
    method: 'POST',
    path: '/payments/webhooks/stripe',
    upstream: 'payments',
    access: 'public',
    // The signature covers the raw body, so Payments needs it as sent.
    forwardHeaders: ['stripe-signature'],
    summary: 'Stripe webhook (called by Stripe, signed)',
    tag: 'payments',
    responses: {
      200: { description: 'The event was handled or ignored' },
      400: { description: 'The signature is missing or invalid' },
    },
  },
];

const catalogRoutes: Route[] = [
  {
    method: 'GET',
    path: '/venues',
    upstream: 'catalog',
    access: 'public',
    summary: 'List active venues',
    tag: 'catalog',
    query: venueListQuery,
    responses: {
      200: { description: 'A page of venues', schema: venueListJson },
      400: { description: 'Invalid query' },
    },
  },
  {
    method: 'GET',
    path: '/venues/:venueId',
    upstream: 'catalog',
    access: 'public',
    summary: 'An active venue with its resources, services, hours and prices',
    tag: 'catalog',
    responses: {
      200: { description: 'The venue', schema: venueJson },
      404: { description: 'No such active venue' },
    },
  },
  {
    method: 'GET',
    path: '/venues/:venueId/availability',
    upstream: 'catalog',
    access: 'public',
    summary: 'Free slots of a service, with a price each',
    tag: 'catalog',
    query: availabilityQuery,
    responses: {
      200: { description: 'Free slots in the venue time zone', schema: availabilityJson },
      400: { description: 'Invalid query' },
      404: { description: 'Unknown venue, service or resource' },
    },
  },
  {
    method: 'GET',
    path: '/venues/:venueId/embed',
    upstream: 'catalog',
    access: 'public',
    summary: "The websites that may embed a venue's widget",
    tag: 'catalog',
    responses: {
      200: { description: 'The origins, of a venue of any status', schema: embedOriginsJson },
      404: { description: 'No such venue' },
    },
  },
  owner(
    'PUT',
    '/venues/:venueId/embed',
    'Replace the websites that may embed a venue',
    { 200: { description: 'The origins', schema: embedOriginsJson } },
    embedOriginsDto,
  ),
  owner('GET', '/owner/venues', "The caller's venues, archived ones included", {
    200: { description: 'Your venues', schema: ownerVenueListJson },
  }),
  owner('GET', '/owner/venues/:venueId', 'One of your venues', {
    200: { description: 'The venue', schema: venueJson },
  }),
  owner(
    'POST',
    '/venues',
    'Create a venue',
    { 201: { description: 'The new venue', schema: venueJson } },
    venueCreateDto,
  ),
  owner(
    'PATCH',
    '/venues/:venueId',
    'Update a venue',
    { 200: { description: 'The venue', schema: venueJson } },
    venueUpdateDto,
  ),
  owner('POST', '/venues/:venueId/resubmit', 'Send a rejected venue back for review', {
    200: { description: 'The pending venue', schema: venueJson },
    409: { description: 'The venue is not rejected' },
  }),
  owner('POST', '/venues/:venueId/archive', 'Archive a venue', {
    200: { description: 'The archived venue', schema: venueJson },
  }),
  owner(
    'POST',
    '/venues/:venueId/resources',
    'Add a resource',
    { 201: { description: 'The new resource', schema: resourceJson } },
    resourceCreateDto,
  ),
  owner(
    'PATCH',
    '/venues/:venueId/resources/:resourceId',
    'Update a resource',
    { 200: { description: 'The resource', schema: resourceJson } },
    resourceUpdateDto,
  ),
  owner('POST', '/venues/:venueId/resources/:resourceId/archive', 'Archive a resource', {
    200: { description: 'The archived resource', schema: resourceJson },
  }),
  owner(
    'POST',
    '/venues/:venueId/services',
    'Add a service',
    { 201: { description: 'The new service', schema: serviceJson } },
    serviceCreateDto,
  ),
  owner(
    'PATCH',
    '/venues/:venueId/services/:serviceId',
    'Update a service',
    { 200: { description: 'The service', schema: serviceJson } },
    serviceUpdateDto,
  ),
  owner('POST', '/venues/:venueId/services/:serviceId/archive', 'Archive a service', {
    200: { description: 'The archived service', schema: serviceJson },
  }),
  owner(
    'PUT',
    '/venues/:venueId/opening-hours',
    'Replace the weekly opening hours',
    { 200: { description: 'The opening hours', schema: openingHoursDto } },
    openingHoursDto,
  ),
  owner(
    'POST',
    '/venues/:venueId/exceptions',
    'Add a closure or special hours for a date',
    {
      201: { description: 'The exception', schema: exceptionJson },
      409: { description: 'An exception for that date and target exists' },
    },
    exceptionCreateDto,
  ),
  owner('DELETE', '/venues/:venueId/exceptions/:exceptionId', 'Remove an exception', {
    204: { description: 'Removed' },
  }),
  owner(
    'POST',
    '/venues/:venueId/services/:serviceId/pricing-rules',
    'Add a pricing rule',
    {
      201: { description: 'The rule', schema: pricingRuleJson },
      409: { description: 'Overlaps another rule of the service' },
    },
    pricingRuleCreateDto,
  ),
  owner(
    'DELETE',
    '/venues/:venueId/services/:serviceId/pricing-rules/:ruleId',
    'Remove a pricing rule',
    { 204: { description: 'Removed' } },
  ),
];

/**
 * A staff-only route, to Auth for admins unless overridden. Only the staff create takes
 * `Idempotency-Key`; no response has credentials.
 */
const admin = (
  method: HttpMethod,
  path: string,
  summary: string,
  responses: Route['responses'],
  extra: Partial<Pick<Route, 'upstream' | 'access' | 'request' | 'query' | 'idempotent'>> = {},
): Route => ({
  method,
  path,
  upstream: 'auth',
  access: ADMINS,
  summary,
  tag: 'admin',
  responses,
  ...extra,
});
const noStaff = { description: 'No such staff account' };
const noUser = { description: 'No such user' };

const MODERATORS = [...ADMINS, 'moderator'] as const;
/** A staff decision on a venue, in Catalog. */
const decision = (
  action: string,
  summary: string,
  access: readonly UserRole[],
  request?: z.ZodType,
): Route => {
  const responses: Route['responses'] = {
    200: { description: 'The venue', schema: adminVenueJson },
    404: { description: 'No such venue' },
    409: { description: "The venue's status does not allow it" },
  };
  if (request) responses[400] = { description: 'Invalid reason' };
  return admin('POST', `/admin/venues/:venueId/${action}`, summary, responses, {
    upstream: 'catalog',
    access,
    ...(request && { request }),
  });
};

const adminRoutes: Route[] = [
  admin(
    'POST',
    '/admin/staff',
    'Create a staff account with a temporary password',
    {
      201: { description: 'The new account', schema: staffAccount },
      409: { description: 'Email already registered' },
    },
    { request: createStaffDto, idempotent: true },
  ),
  admin('GET', '/admin/staff', 'Every staff account, oldest first', {
    200: { description: 'The staff', schema: staffList },
  }),
  admin('POST', '/admin/staff/:id/deactivate', 'Deactivate a staff account', {
    200: { description: 'The deactivated account', schema: staffAccount },
    404: noStaff,
  }),
  admin(
    'GET',
    '/admin/users',
    'Client and owner accounts, newest first',
    {
      200: { description: 'A page of users', schema: adminUserList },
      400: { description: 'Invalid query' },
    },
    { query: adminUserListQuery },
  ),
  admin('POST', '/admin/users/:id/block', 'Block a user', {
    200: { description: 'The blocked account', schema: adminUser },
    404: noUser,
  }),
  admin('POST', '/admin/users/:id/unblock', 'Unblock a user', {
    200: { description: 'The unblocked account', schema: adminUser },
    404: noUser,
  }),
  admin(
    'GET',
    '/admin/venues',
    'Venues of any status, oldest first',
    {
      200: { description: 'A page of venues', schema: adminVenueListJson },
      400: { description: 'Invalid query' },
    },
    { upstream: 'catalog', access: MODERATORS, query: adminVenueListQuery },
  ),
  admin(
    'GET',
    '/admin/venues/:venueId',
    'A venue of any status',
    {
      200: { description: 'The venue', schema: adminVenueJson },
      404: { description: 'No such venue' },
    },
    { upstream: 'catalog', access: MODERATORS },
  ),
  decision('approve', 'Make a pending venue public', MODERATORS),
  decision('reject', 'Reject a pending venue', MODERATORS, venueReasonDto),
  decision('suspend', 'Take an active venue down', ADMINS, venueReasonDto),
  decision('restore', 'Make a suspended venue public again', ADMINS),
];

const statsRoutes: Route[] = [
  {
    method: 'GET',
    path: '/admin/stats',
    upstream: { users: 'auth', venues: 'catalog', bookings: 'booking', payments: 'payments' },
    access: staffRoles,
    summary: 'Platform statistics; a part is null when its service cannot give it',
    tag: 'admin',
    query: statsQuery,
    responses: {
      200: { description: 'The statistics of each service', schema: platformStatsJson },
      400: { description: 'Unsupported period' },
    },
  },
  {
    method: 'GET',
    path: '/owner/stats',
    upstream: 'booking',
    access: OWNER,
    summary: "Bookings and revenue of the owner's venues",
    tag: 'booking',
    query: statsQuery,
    responses: {
      200: { description: 'Every venue of the caller', schema: ownerStatsJson },
      400: { description: 'Unsupported period' },
      503: { description: 'Catalog could not list the venues' },
    },
  },
];

/** Every public route. Anything not listed here is 404 at the gateway. */
export const routes: readonly Route[] = [
  {
    method: 'POST',
    path: '/auth/register',
    upstream: 'auth',
    access: 'public',
    idempotent: true,
    summary: 'Create a client or owner account',
    tag: 'auth',
    request: registerDto,
    responses: {
      201: { description: 'The new user', schema: publicUser },
      409: { description: 'Email already registered' },
    },
  },
  {
    method: 'POST',
    path: '/auth/login',
    upstream: 'auth',
    access: 'public',
    summary: 'Log in and get a token pair',
    tag: 'auth',
    request: loginDto,
    responses: {
      200: { description: 'Access and refresh tokens', schema: tokenPair },
      403: { description: 'Problem type `account-blocked` or `password-change-required`' },
    },
  },
  {
    method: 'POST',
    path: '/auth/change-password',
    upstream: 'auth',
    access: 'public',
    summary: 'Change a password and get a new token pair',
    tag: 'auth',
    request: changePasswordDto,
    responses: {
      200: { description: 'A new token pair', schema: tokenPair },
      401: { description: 'Wrong email or password' },
      403: { description: 'The account is blocked (problem type `account-blocked`)' },
    },
  },
  {
    method: 'POST',
    path: '/auth/refresh',
    upstream: 'auth',
    access: 'public',
    summary: 'Rotate a refresh token',
    tag: 'auth',
    request: refreshDto,
    responses: { 200: { description: 'A new token pair', schema: tokenPair } },
  },
  {
    method: 'POST',
    path: '/auth/logout',
    upstream: 'auth',
    access: 'public',
    summary: "Revoke the refresh token's session",
    tag: 'auth',
    request: logoutDto,
    responses: { 204: { description: 'Logged out' } },
  },
  {
    method: 'GET',
    path: '/auth/me',
    upstream: 'auth',
    access: ALL_ROLES,
    summary: 'The current user',
    tag: 'auth',
    responses: { 200: { description: 'The caller', schema: publicUser } },
  },
  ...adminRoutes,
  ...catalogRoutes,
  ...bookingRoutes,
  ...venueCancelRoutes,
  ...paymentRoutes,
  ...statsRoutes,
];

/** Finds the route for a method and path (query string ignored). */
export function matchRoute(
  table: readonly Route[],
  method: string,
  pathname: string,
): Route | undefined {
  return table.find((route) => route.method === method && patternFor(route).test({ pathname }));
}

const patterns = new WeakMap<Route, URLPattern>();
function patternFor(route: Route): URLPattern {
  let pattern = patterns.get(route);
  if (!pattern) {
    pattern = new URLPattern({ pathname: route.path });
    patterns.set(route, pattern);
  }
  return pattern;
}
