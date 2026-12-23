import { NextResponse, type NextRequest } from 'next/server.js';
import { forwardedIp } from './forwarded.js';
import { loginHref } from './next-path.js';
import { refreshTokens, sessionCookies, type SessionCookieNames } from './session.js';

export interface SessionProxyOptions {
  cookies: SessionCookieNames;
  /** A function: the environment is read on the first request, not when the module loads. */
  gatewayUrl: () => string;
  /** Pages a signed-out visitor is sent to `/login` from. */
  needsSession: (pathname: string) => boolean;
}

export function createSessionProxy({
  cookies: names,
  gatewayUrl,
  needsSession,
}: SessionProxyOptions) {
  /**
   * Runs before every page and server action. A missing access token with a refresh token present is
   * refreshed once here, and the new pair reaches both the page (request cookies) and the browser.
   */
  return async function proxy(request: NextRequest): Promise<NextResponse> {
    const { pathname, search } = request.nextUrl;
    const refreshToken = request.cookies.get(names.refresh)?.value;
    // Link prefetches must not rotate the refresh token: two racing refreshes would revoke the session.
    const prefetch = request.headers.has('next-router-prefetch');

    let issued: ReturnType<typeof sessionCookies> | undefined;
    let cleared = false;
    if (!request.cookies.has(names.access) && refreshToken && !prefetch) {
      const tokens = await refreshTokens(gatewayUrl(), refreshToken, forwardedIp(request.headers));
      if (tokens) {
        issued = sessionCookies(names, tokens);
        for (const c of issued) request.cookies.set(c.name, c.value);
      } else {
        cleared = true;
        request.cookies.delete(names.access);
        request.cookies.delete(names.refresh);
      }
    }

    const signedIn = request.cookies.has(names.access);
    const response =
      needsSession(pathname) && !signedIn && !(prefetch && refreshToken)
        ? NextResponse.redirect(new URL(loginHref(pathname + search), request.url))
        : NextResponse.next({ request: { headers: request.headers } });

    for (const c of issued ?? []) response.cookies.set(c.name, c.value, c.options);
    if (cleared) {
      response.cookies.delete(names.access);
      response.cookies.delete(names.refresh);
    }
    return response;
  };
}
