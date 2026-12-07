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
  expect(matchRoute(routes, 'GET', '/auth/me')?.access).toEqual(['client', 'owner', 'operator']);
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
  for (const path of ['/auth/login', '/auth/refresh', '/auth/logout']) {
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
