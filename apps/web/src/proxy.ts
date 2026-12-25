import { createSessionProxy } from '@reservo/web-session/proxy';
import { NextResponse, type NextRequest } from 'next/server';
import { getConfig } from './config';
import { frameAncestors, widgetTheme } from './lib/widget';
import { embedOrigins } from './server/embed-origins';
import { cookieNames } from './server/session';

const session = createSessionProxy({
  cookies: cookieNames,
  gatewayUrl: () => getConfig().gatewayUrl,
  needsSession: (pathname) => pathname === '/bookings' || pathname.startsWith('/bookings/'),
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A widget page is anonymous (no session refresh). It gets its own framing rule, and the layouts,
 * which see no query, get the theme and the checked host origin as request headers.
 */
async function embed(request: NextRequest): Promise<NextResponse> {
  const { pathname, searchParams } = request.nextUrl;
  const venueId = pathname.split('/')[2] ?? '';
  // The session cookies come along when the framing site is on Reservo's own domain.
  request.headers.delete('cookie');
  const origins = UUID.test(venueId) ? await embedOrigins(venueId, request.headers) : undefined;
  const { businessUrl } = getConfig();

  request.headers.set('x-embed-theme', widgetTheme(searchParams.get('theme')));
  const origin = searchParams.get('origin');
  if (origin && origins && [...origins, new URL(businessUrl).origin].includes(origin)) {
    request.headers.set('x-embed-origin', origin);
  }
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.headers.set('content-security-policy', frameAncestors(origins, businessUrl));
  return response;
}

export function proxy(request: NextRequest) {
  // Only this proxy may set them.
  request.headers.delete('x-embed-theme');
  request.headers.delete('x-embed-origin');
  return request.nextUrl.pathname.startsWith('/embed/') ? embed(request) : session(request);
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|embed\\.js).*)'] };
