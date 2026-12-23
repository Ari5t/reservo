'use server';

import { loginHref } from '@reservo/web-session';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { text } from './form';
import { callGateway } from './gateway';

export interface NewStaffState {
  error?: 'email-taken' | 'not-allowed' | 'unavailable';
  /** Gateway field errors, by field name. */
  fields?: Record<string, string>;
  /** Echoed back so the form keeps what was typed. The password is not. */
  email?: string;
  role?: 'admin' | 'moderator';
  /** The address of the account just created. */
  created?: string;
}

export async function createStaffAction(
  _previous: NewStaffState,
  data: FormData,
): Promise<NewStaffState> {
  const email = text(data, 'email').trim();
  const password = text(data, 'password');
  const role = z.enum(['admin', 'moderator']).catch('moderator').parse(text(data, 'role'));

  const outcome = await callGateway((api) =>
    api.POST('/admin/staff', { body: { email, password, role } }),
  );
  switch (outcome.kind) {
    case 'ok':
      revalidatePath('/staff');
      return { created: outcome.data.email };
    case 'unauthorized':
      return redirect(loginHref('/staff'));
    case 'conflict':
      return { error: 'email-taken', email, role };
    case 'forbidden':
      return { error: 'not-allowed', email, role };
    case 'invalid':
      return { fields: outcome.fields, email, role };
    default:
      return { error: 'unavailable', email, role };
  }
}
