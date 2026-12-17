import type { UserRole } from '@reservo/contracts';
import { cookies } from 'next/headers';
import { ACCESS_COOKIE, roleFromToken } from './session';

/** The signed-in visitor's role, for navigation only; undefined when signed out. */
export async function currentRole(): Promise<UserRole | undefined> {
  return roleFromToken((await cookies()).get(ACCESS_COOKIE)?.value);
}
