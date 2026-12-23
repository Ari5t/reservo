import { loginHref, type Outcome } from '@reservo/web-session';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { z } from 'zod';

export type Refusal = 'not-allowed' | 'changed' | 'invalid' | 'unavailable';

/** What a form action answers. An empty object is success. */
export interface FormState {
  error?: Refusal | 'overlap' | 'exists';
  /** Names of the refused fields; the form words the rule of each. */
  fields?: string[];
}

/**
 * What an action answers when the gateway said no. A lost session goes to sign-in and back to
 * `path`. `unavailable` and `invalid` leave the page alone, so the form stays; anything else (409,
 * 404) means the data moved on, so the page is read again.
 */
export function refusal(
  outcome: Exclude<Outcome<unknown>, { kind: 'ok' }>,
  path: string,
): FormState {
  switch (outcome.kind) {
    case 'unauthorized':
      return redirect(loginHref(path));
    case 'forbidden':
      return { error: 'not-allowed' };
    case 'unavailable':
      return { error: 'unavailable' };
    case 'invalid':
      return { error: 'invalid', fields: Object.keys(outcome.fields) };
    default:
      revalidatePath(path);
      return { error: 'changed' };
  }
}

/** The fields a contract refuses, by their dotted path. */
export const refused = (error: z.ZodError): FormState => ({
  fields: error.issues.map((issue) => issue.path.join('.')),
});
