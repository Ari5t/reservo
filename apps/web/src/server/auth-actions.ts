'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { safeNext } from '../lib/next-path';
import { callGateway } from './gateway';
import { ACCESS_COOKIE, REFRESH_COOKIE, sessionCookies } from './session';

export interface AuthFormState {
  error?: 'credentials' | 'email-taken' | 'unavailable' | 'signed-up-sign-in-failed';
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
  for (const c of sessionCookies(outcome.data)) store.set(c.name, c.value, c.options);
  return outcome;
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
  if (outcome.kind === 'ok') redirect(next);
  // One message for every refusal, so it never says which field was wrong.
  if (outcome.kind === 'unavailable') return { error: 'unavailable', email };
  return { error: 'credentials', email };
}

export async function registerAction(
  _previous: AuthFormState,
  data: FormData,
): Promise<AuthFormState> {
  const email = text(data, 'email').trim();
  const password = text(data, 'password');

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
  if (outcome.kind === 'ok') redirect('/');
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
