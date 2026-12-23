import { forbidden } from 'next/navigation';
import type { ReactNode } from 'react';
import { currentRole } from '../../server/gateway';

/** Player pages. Owners have no bookings; a signed-out visitor never gets here (the proxy). */
export default async function BookingsLayout({ children }: { children: ReactNode }) {
  if ((await currentRole()) === 'owner') forbidden();
  return children;
}
