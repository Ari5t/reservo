import { safeNext } from '@reservo/web-session';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { callGateway } from './gateway';
import { ACCESS_COOKIE } from './session';

/**
 * The sanitized `next` of a sign-in page. A person who is already signed in goes where signing in
 * would have taken them. The gateway confirms the token first, so a revoked or forged cookie shows
 * the form instead of bouncing back to a page that sent it here.
 */
export async function signInNext(raw: string | undefined): Promise<string> {
  const next = safeNext(raw);
  if (
    (await cookies()).has(ACCESS_COOKIE) &&
    (await callGateway((api) => api.GET('/auth/me'))).kind === 'ok'
  ) {
    redirect(next === '/' ? '/venues' : next);
  }
  return next;
}
