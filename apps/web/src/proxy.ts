import { createSessionProxy } from '@reservo/web-session/proxy';
import { getConfig } from './config';
import { cookieNames } from './server/session';

export const proxy = createSessionProxy({
  cookies: cookieNames,
  gatewayUrl: () => getConfig().gatewayUrl,
  needsSession: (pathname) =>
    ['/bookings', '/dashboard'].some(
      (base) => pathname === base || pathname.startsWith(`${base}/`),
    ),
});

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
