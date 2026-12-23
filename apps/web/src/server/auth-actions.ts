'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { roleFromToken, safeNext, sessionCookies } from '@reservo/web-session';
import { homeFor, parseBookingNext } from '../lib/next-path';
import { callGateway } from './gateway';
import { holdSlot } from './hold';
import { ACCESS_COOKIE, cookieNames, REFRESH_COOKIE } from './session';

export interface AuthFormState {
  error?:
    'credentials' | 'not-allowed' | 'email-taken' | 'unavailable' | 'signed-up-sign-in-failed';
  /** Gateway field errors, by field name. */
  fields?: Record<string, string>;
  /** Echoed back so the form keeps what was typed. */
  email?: string;
}

const text = (data: FormData, name: string) => {
  const value = data.get(name);
  return typeof value === 'string' ? value : '';
};

async function signIn(email: string, password: string) {
  const outcome = await callGateway((api) =>
    api.POST('/auth/login', { body: { email, password } }),
  );
  if (outcome.kind !== 'ok') return outcome;
  const store = await cookies();
  for (const c of sessionCookies(cookieNames, outcome.data)) store.set(c.name, c.value, c.options);
  return outcome;
}

/**
 * Where a person lands after signing in. A booking choice in `next` is held at once; otherwise
 * `next`, or the role's home when there is none.
 */
async function landAfterSignIn(next: string, key: string, accessToken: string): Promise<never> {
  const choice = parseBookingNext(next);
  if (choice) {
    const hold = await holdSlot(
      {
        venueId: choice.venueId,
        serviceId: choice.service,
        resourceId: choice.court,
        startsAt: choice.slot,
      },
      key,
    );
    if (hold.kind === 'ok') redirect(`/bookings/${hold.data.id}/pay`);
    // The venue page shows why, with the same choice.
    if (hold.kind === 'conflict') redirect(`${next}&notice=slot-taken`);
    if (hold.kind === 'forbidden') redirect(`${next}&notice=owner-cannot-book`);
    redirect(next);
  }
  redirect(next === '/' ? homeFor(roleFromToken(accessToken)) : next);
}

export async function loginAction(
  _previous: AuthFormState,
  data: FormData,
): Promise<AuthFormState> {
  const email = text(data, 'email').trim();
  const password = text(data, 'password');
  const next = safeNext(text(data, 'next'));
  if (!email || !password) return { error: 'credentials', email };

  const outcome = await signIn(email, password);
  if (outcome.kind === 'ok')
    return landAfterSignIn(next, text(data, 'idempotencyKey'), outcome.data.accessToken);
  if (outcome.kind === 'unavailable') return { error: 'unavailable', email };
  // 403: the password was right, but the account is blocked or belongs in another app.
  if (outcome.kind === 'forbidden') return { error: 'not-allowed', email };
  // One message for every other refusal, so it never says which field was wrong.
  return { error: 'credentials', email };
}

export async function registerAction(
  _previous: AuthFormState,
  data: FormData,
): Promise<AuthFormState> {
  const email = text(data, 'email').trim();
  const password = text(data, 'password');
  const next = safeNext(text(data, 'next'));

  const created = await callGateway((api) =>
    api.POST('/auth/register', { body: { email, password } }),
  );
  switch (created.kind) {
    case 'ok':
      break;
    case 'conflict':
      return { error: 'email-taken', email };
    case 'invalid':
      return { fields: created.fields, email };
    default:
      return { error: 'unavailable', email };
  }

  const outcome = await signIn(email, password);
  if (outcome.kind === 'ok')
    return landAfterSignIn(next, text(data, 'idempotencyKey'), outcome.data.accessToken);
  return { error: 'signed-up-sign-in-failed', email };
}

export async function signOutAction(): Promise<void> {
  const store = await cookies();
  const refreshToken = store.get(REFRESH_COOKIE)?.value;
  if (refreshToken) {
    // The cookies go either way: a gateway outage must not keep someone signed in.
    await callGateway((api) => api.POST('/auth/logout', { body: { refreshToken } }));
  }
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
  redirect('/');
}
