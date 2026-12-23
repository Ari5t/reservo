import { forbidden } from 'next/navigation';
import type { ReactNode } from 'react';
import { isStaff } from '../../lib/permissions';
import { currentRole } from '../../server/gateway';

/** Every staff page. A signed-out visitor never gets here (the proxy sends them to sign in). */
export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  if (!isStaff(await currentRole())) forbidden();
  return children;
}
