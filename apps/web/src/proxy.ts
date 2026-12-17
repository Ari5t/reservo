import { NextResponse, type NextRequest } from 'next/server';
import { getConfig } from './config';
import { loginHref } from './lib/next-path';
import { forwardedIp } from './server/forwarded';
import { ACCESS_COOKIE, REFRESH_COOKIE, refreshTokens, sessionCookies } from './server/session';

const needsSession = (pathname: string) =>
  ['/bookings', '/dashboard'].some((base) => pathname === base || pathname.startsWith(`${base}/`));

/**
 * Runs before every page and server action. A missing access token with a refresh token present is
 * refreshed once here, and the new pair reaches both the page (request cookies) and the browser.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  // Link prefetches must not rotate the refresh token: two racing refreshes would revoke the session.
  const prefetch = request.headers.has('next-router-prefetch');

  let issued: ReturnType<typeof sessionCookies> | undefined;
  let cleared = false;
  if (!request.cookies.has(ACCESS_COOKIE) && refreshToken && !prefetch) {
    const tokens = await refreshTokens(
      getConfig().gatewayUrl,
      refreshToken,
      forwardedIp(request.headers),
    );
    if (tokens) {
      issued = sessionCookies(tokens);
      for (const c of issued) request.cookies.set(c.name, c.value);
    } else {
      cleared = true;
      request.cookies.delete(ACCESS_COOKIE);
      request.cookies.delete(REFRESH_COOKIE);
    }
  }

  const signedIn = request.cookies.has(ACCESS_COOKIE);
  const response =
    needsSession(pathname) && !signedIn && !(prefetch && refreshToken)
      ? NextResponse.redirect(new URL(loginHref(pathname + search), request.url))
      : NextResponse.next({ request: { headers: request.headers } });

  for (const c of issued ?? []) response.cookies.set(c.name, c.value, c.options);
  if (cleared) {
    response.cookies.delete(ACCESS_COOKIE);
    response.cookies.delete(REFRESH_COOKIE);
  }
  return response;
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
