'use server';

import { safeNext } from '@reservo/web-session';
import { redirect } from 'next/navigation';
import { text } from './form';
import { callGateway, endSession, startSession } from './gateway';

export interface AuthState {
  error?:
    'credentials' | 'not-allowed' | 'email-taken' | 'unavailable' | 'signed-up-sign-in-failed';
  /** Gateway field errors, by field name. */
  fields?: Record<string, string>;
  /** Echoed back so the form keeps what was typed. A password is never echoed. */
  email?: string;
}

async function signIn(email: string, password: string) {
  const outcome = await callGateway((api) =>
    api.POST('/auth/login', { body: { email, password } }),
  );
  if (outcome.kind === 'ok') await startSession(outcome.data);
  return outcome;
}

/** `/` only redirects to the venues, so it is skipped. */
const land = (next: string): never => redirect(next === '/' ? '/venues' : next);

export async function loginAction(data: FormData): Promise<AuthState> {
  const email = text(data, 'email').trim();
  const password = text(data, 'password');
  if (!email || !password) return { error: 'credentials', email };

  const outcome = await signIn(email, password);
  if (outcome.kind === 'ok') return land(safeNext(text(data, 'next')));
  if (outcome.kind === 'unavailable') return { error: 'unavailable', email };
  if (outcome.kind === 'forbidden') return { error: 'not-allowed', email };
  // One message for every other refusal, so it never says which field was wrong.
  return { error: 'credentials', email };
}

export async function registerAction(data: FormData): Promise<AuthState> {
  const email = text(data, 'email').trim();
  const password = text(data, 'password');

  const created = await callGateway((api) =>
    api.POST('/auth/register', { body: { email, password, accountType: 'owner' } }),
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
  if (outcome.kind === 'ok') return land(safeNext(text(data, 'next')));
  return { error: 'signed-up-sign-in-failed', email };
}

export async function signOutAction(): Promise<void> {
  await endSession();
  redirect('/login');
}
