import { forbidden } from 'next/navigation';
import type { ReactNode } from 'react';
import { currentRole } from '../../server/gateway';

/** Every owner page. A signed-out visitor never gets here (the proxy sends them to sign in). */
export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  if ((await currentRole()) !== 'owner') forbidden();
  return children;
}
