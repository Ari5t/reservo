import { NextResponse, type NextRequest } from 'next/server.js';
import { forwardedIp } from './forwarded.js';
import { loginHref } from './next-path.js';
import { refreshOnce, sessionCookies, type SessionCookieNames } from './session.js';

export interface SessionProxyOptions {
  cookies: SessionCookieNames;
  /** A function: the environment is read on the first request, not when the module loads. */
  gatewayUrl: () => string;
  /** Pages a signed-out visitor is sent to `/login` from. Server actions are never redirected. */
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
      const tokens = await refreshOnce(gatewayUrl(), refreshToken, forwardedIp(request.headers));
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
    // A redirect would break a server action: the browser cannot read it as an answer. The action
    // runs instead, the gateway refuses it, and it redirects to sign-in itself.
    const action = request.method === 'POST' && request.headers.has('next-action');
    const response =
      !action && needsSession(pathname) && !signedIn && !(prefetch && refreshToken)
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
