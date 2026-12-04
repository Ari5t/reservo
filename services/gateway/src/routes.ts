import {
  loginDto,
  logoutDto,
  publicUser,
  refreshDto,
  registerDto,
  tokenPair,
  type UserRole,
  userRoles,
} from '@reservo/contracts';
import type { z } from 'zod';

export type Upstream = 'auth';
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RouteResponse {
  description: string;
  schema?: z.ZodType;
}

export interface Route {
  method: HttpMethod;
  /** URLPattern pathname syntax, e.g. `/bookings/:id`. Forwarded to the upstream as is. */
  path: string;
  upstream: Upstream;
  /** `public`, or the roles allowed (a valid access token is then required). */
  access: 'public' | readonly UserRole[];
  /** Accepts `Idempotency-Key`. Never set on routes whose responses carry credentials. */
  idempotent?: boolean;
  summary: string;
  tag: string;
  request?: z.ZodType;
  /** Success and route-specific error responses; common errors are added to the document. */
  responses: Record<number, RouteResponse>;
}

export const ALL_ROLES = userRoles;

/** Every public route. Anything not listed here is 404 at the gateway. */
export const routes: readonly Route[] = [
  {
    method: 'POST',
    path: '/auth/register',
    upstream: 'auth',
    access: 'public',
    idempotent: true,
    summary: 'Create a client account',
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
    responses: { 200: { description: 'Access and refresh tokens', schema: tokenPair } },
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
