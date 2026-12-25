import { matchRoute, type Route, routes } from './routes.js';

const route = (method: Route['method'], path: string): Route => ({
  method,
  path,
  upstream: 'auth',
  access: 'public',
  summary: '',
  tag: 't',
  responses: {},
});

test('matches method and path', () => {
  expect(matchRoute(routes, 'POST', '/auth/register')?.path).toBe('/auth/register');
  expect(matchRoute(routes, 'GET', '/auth/me')?.access).toEqual([
    'client',
    'owner',
    'operator',
    'superadmin',
    'admin',
    'moderator',
  ]);
});

test('a wrong method or unknown path does not match', () => {
  expect(matchRoute(routes, 'GET', '/auth/register')).toBeUndefined();
  expect(matchRoute(routes, 'GET', '/internal/users')).toBeUndefined();
  expect(matchRoute(routes, 'GET', '/auth/me/extra')).toBeUndefined();
});

test('path parameters match one segment', () => {
  const table = [route('GET', '/bookings/:id')];
  expect(matchRoute(table, 'GET', '/bookings/42')).toBe(table[0]);
  expect(matchRoute(table, 'GET', '/bookings/42/cancel')).toBeUndefined();
});

test('token-issuing routes never accept Idempotency-Key', () => {
  for (const path of ['/auth/login', '/auth/refresh', '/auth/logout', '/auth/change-password']) {
    expect(matchRoute(routes, 'POST', path)?.idempotent).toBeFalsy();
  }
  expect(matchRoute(routes, 'POST', '/auth/register')?.idempotent).toBe(true);
});

test('catalog management is owner-only and creates accept Idempotency-Key', () => {
  expect(matchRoute(routes, 'POST', '/venues')).toMatchObject({
    access: ['owner'],
    idempotent: true,
  });
  expect(matchRoute(routes, 'PATCH', '/venues/v1')).toMatchObject({ access: ['owner'] });
  expect(matchRoute(routes, 'POST', '/venues/v1/archive')?.idempotent).toBe(false);
  expect(matchRoute(routes, 'GET', '/venues/v1/availability')?.access).toBe('public');
  expect(matchRoute(routes, 'GET', '/venues/v1')?.upstream).toBe('catalog');
});

test('booking routes are client-only; only creating takes Idempotency-Key', () => {
  for (const [method, path] of [
    ['POST', '/bookings'],
    ['GET', '/bookings'],
    ['GET', '/bookings/b1'],
    ['POST', '/bookings/b1/cancel'],
  ] as const) {
    const found = matchRoute(routes, method, path);
    expect(found).toMatchObject({ upstream: 'booking', access: ['client'] });
    expect(Boolean(found?.idempotent)).toBe(method === 'POST' && path === '/bookings');
  }
});

test("the owner's venue bookings route is owner-only and goes to Booking", () => {
  expect(matchRoute(routes, 'GET', '/owner/venues/v1/bookings')).toMatchObject({
    upstream: 'booking',
    access: ['owner'],
  });
  expect(matchRoute(routes, 'GET', '/owner/venues/v1')?.upstream).toBe('catalog');
  expect(matchRoute(routes, 'POST', '/owner/venues/v1/bookings')).toBeUndefined();
});

test('payments: clients read their payment; the webhook is public and forwards the signature', () => {
  expect(matchRoute(routes, 'GET', '/payments')).toMatchObject({
    upstream: 'payments',
    access: ['client'],
  });
  expect(matchRoute(routes, 'POST', '/payments/webhooks/stripe')).toMatchObject({
    upstream: 'payments',
    access: 'public',
    forwardHeaders: ['stripe-signature'],
  });
  expect(routes.filter((r) => r.forwardHeaders).map((r) => r.path)).toEqual([
    '/payments/webhooks/stripe',
  ]);
});

test('staff routes go to Auth for superadmin and admin; only creating takes Idempotency-Key', () => {
  for (const [method, path] of [
    ['POST', '/admin/staff'],
    ['GET', '/admin/staff'],
    ['POST', '/admin/staff/s1/deactivate'],
    ['GET', '/admin/users'],
    ['POST', '/admin/users/u1/block'],
    ['POST', '/admin/users/u1/unblock'],
  ] as const) {
    const found = matchRoute(routes, method, path);
    expect(found).toMatchObject({ upstream: 'auth', access: ['superadmin', 'admin'] });
    expect(Boolean(found?.idempotent)).toBe(method === 'POST' && path === '/admin/staff');
  }
  expect(matchRoute(routes, 'POST', '/auth/change-password')?.access).toBe('public');
});

test('venue moderation goes to Catalog; only admins suspend and restore; nothing is idempotent', () => {
  const moderators = ['superadmin', 'admin', 'moderator'];
  const admins = ['superadmin', 'admin'];
  for (const [method, path, access] of [
    ['GET', '/admin/venues', moderators],
    ['GET', '/admin/venues/v1', moderators],
    ['POST', '/admin/venues/v1/approve', moderators],
    ['POST', '/admin/venues/v1/reject', moderators],
    ['POST', '/admin/venues/v1/suspend', admins],
    ['POST', '/admin/venues/v1/restore', admins],
    ['POST', '/venues/v1/resubmit', ['owner']],
  ] as const) {
    const found = matchRoute(routes, method, path);
    expect(found).toMatchObject({ upstream: 'catalog', access });
    expect(found?.idempotent).toBeFalsy();
  }
});

test('cancellation routes go to Booking: the owner one for owners, staff ones for admins', () => {
  expect(matchRoute(routes, 'POST', '/owner/venues/v1/bookings/b1/cancel')).toMatchObject({
    upstream: 'booking',
    access: ['owner'],
  });
  for (const [method, path] of [
    ['GET', '/admin/venues/v1/bookings'],
    ['POST', '/admin/venues/v1/bookings/b1/cancel'],
    ['POST', '/admin/venues/v1/bookings/cancel'],
  ] as const) {
    const found = matchRoute(routes, method, path);
    expect(found).toMatchObject({ upstream: 'booking', access: ['superadmin', 'admin'] });
    expect(found?.idempotent).toBeFalsy();
  }
  expect(matchRoute(routes, 'GET', '/admin/venues/v1')?.upstream).toBe('catalog');
});

test('statistics: the platform ones come from four services, the owner ones from Booking', () => {
  expect(matchRoute(routes, 'GET', '/admin/stats')).toMatchObject({
    upstream: { users: 'auth', venues: 'catalog', bookings: 'booking', payments: 'payments' },
    access: ['superadmin', 'admin', 'moderator'],
  });
  expect(matchRoute(routes, 'GET', '/owner/stats')).toMatchObject({
    upstream: 'booking',
    access: ['owner'],
  });
  expect(routes.filter((r) => typeof r.upstream !== 'string').map((r) => r.path)).toEqual([
    '/admin/stats',
  ]);
});

test('the embedding list is read by anyone and changed by owners only', () => {
  expect(matchRoute(routes, 'GET', '/venues/v1/embed')).toMatchObject({
    upstream: 'catalog',
    access: 'public',
  });
  expect(matchRoute(routes, 'PUT', '/venues/v1/embed')).toMatchObject({
    upstream: 'catalog',
    access: ['owner'],
  });
});
