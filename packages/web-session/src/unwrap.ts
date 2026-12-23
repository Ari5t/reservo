import { forbidden, notFound, redirect } from 'next/navigation.js';
import { loginHref } from './next-path.js';
import type { Outcome } from './problem.js';

/**
 * The data of a page-level gateway call. Not found and rejected input show the not-found page; a
 * lost session goes to sign-in; a wrong role shows the forbidden page; an unreachable gateway reaches the route's error boundary.
 */
export function unwrap<T>(outcome: Outcome<T>, next: string): T {
  switch (outcome.kind) {
    case 'ok':
      return outcome.data;
    case 'unauthorized':
      return redirect(loginHref(next));
    case 'forbidden':
      return forbidden();
    case 'unavailable':
      throw new Error('The gateway is unavailable');
    default:
      return notFound();
  }
}
