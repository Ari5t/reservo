'use server';

import { redirect } from 'next/navigation';
import { safeNext } from '@reservo/web-session';
import { text } from './form';
import { callGateway, endSession, startSession } from './gateway';

export interface LoginState {
  error?: 'credentials' | 'not-allowed' | 'unavailable';
  /** The password was temporary: the form now asks for a new one. */
  changePassword?: boolean;
  /** Gateway field errors, by field name. */
  fields?: Record<string, string>;
  /** Echoed back so the form keeps what was typed. A password is never echoed. */
  email?: string;
}

/** `/` only redirects to the queue, so it is skipped. */
const landing = (next: string) => (next === '/' ? '/venues' : next);

export async function loginAction(data: FormData): Promise<LoginState> {
  const email = text(data, 'email').trim();
  const password = text(data, 'password');
  if (!email || !password) return { error: 'credentials', email };

  const outcome = await callGateway((api) =>
    api.POST('/auth/login', { body: { email, password } }),
  );
  if (outcome.kind === 'ok') {
    await startSession(outcome.data);
    return redirect(landing(safeNext(text(data, 'next'))));
  }
  if (outcome.kind === 'unavailable') return { error: 'unavailable', email };
  if (outcome.kind === 'forbidden') {
    return outcome.type === 'password-change-required'
      ? { changePassword: true, email }
      : { error: 'not-allowed', email };
  }
  // One message for every other refusal, so it never says which field was wrong.
  return { error: 'credentials', email };
}

export async function changePasswordAction(data: FormData): Promise<LoginState> {
  const email = text(data, 'email').trim();
  const currentPassword = text(data, 'password');
  const newPassword = text(data, 'newPassword');
  if (!email || !currentPassword) return { error: 'credentials', email };

  // The gateway words the rules of the new password.
  const outcome = await callGateway((api) =>
    api.POST('/auth/change-password', { body: { email, currentPassword, newPassword } }),
  );
  if (outcome.kind === 'ok') {
    await startSession(outcome.data);
    return redirect(landing(safeNext(text(data, 'next'))));
  }
  if (outcome.kind === 'invalid') return { changePassword: true, email, fields: outcome.fields };
  if (outcome.kind === 'unavailable') return { changePassword: true, email, error: 'unavailable' };
  if (outcome.kind === 'forbidden') return { error: 'not-allowed', email };
  return { error: 'credentials', email };
}

export async function signOutAction(): Promise<void> {
  await endSession();
  redirect('/login');
}
