import { createSessionProxy } from '@reservo/web-session/proxy';
import type { NextRequest } from 'next/server';
import { getConfig } from './config';
import { cookieNames } from './server/session';

const session = (needsSession: (pathname: string) => boolean) =>
  createSessionProxy({
    cookies: cookieNames,
    gatewayUrl: () => getConfig().gatewayUrl,
    needsSession,
  });
const pages = session((pathname) => pathname !== '/login');
// A redirect from here would break a server action: the browser cannot read it as an answer. The
// action runs instead, the gateway refuses it, and it redirects to sign-in itself.
const actions = session(() => false);

export const proxy = (request: NextRequest) =>
  request.method === 'POST' && request.headers.has('next-action')
    ? actions(request)
    : pages(request);

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
