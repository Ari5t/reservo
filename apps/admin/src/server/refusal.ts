import { loginHref } from '@reservo/web-session';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

export type Refusal = 'not-allowed' | 'already-decided' | 'invalid' | 'unavailable';

/**
 * What a staff action answers when the gateway said no. A lost session goes to sign-in and back to
 * `path`. `not-allowed` and `unavailable` leave the page alone, so the open dialog stays; anything
 * else means the data moved on, so the page is read again.
 */
export function refusal(kind: string, path: string): Refusal {
  if (kind === 'unauthorized') redirect(loginHref(path));
  if (kind === 'forbidden') return 'not-allowed';
  if (kind === 'unavailable') return 'unavailable';
  if (kind === 'invalid') return 'invalid';
  revalidatePath(path);
  return 'already-decided';
}
