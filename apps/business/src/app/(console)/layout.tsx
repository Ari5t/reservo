import { forbidden } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { ConsoleShell } from '../../components/console-shell';
import { Button } from '../../components/solune';
import { signOutAction } from '../../server/auth-actions';
import { currentRole } from '../../server/gateway';

/** Every owner page. A signed-out visitor never gets here (the proxy sends them to sign in). */
export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  if ((await currentRole()) !== 'owner') forbidden();
  const t = await getTranslations('header');
  return (
    <ConsoleShell
      actions={
        <form action={signOutAction}>
          <Button type="submit" variant="ghost">
            {t('signOut')}
          </Button>
        </form>
      }
    >
      {children}
    </ConsoleShell>
  );
}
