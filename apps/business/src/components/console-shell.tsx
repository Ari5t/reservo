'use client';

import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { AppShell } from './solune';

/** The frame of every signed-in page. */
export function ConsoleShell({ actions, children }: { actions: ReactNode; children: ReactNode }) {
  const t = useTranslations('header');
  const pathname = usePathname();
  return (
    <AppShell
      brand={t('brand')}
      navLabel={t('navigation')}
      menuLabel={t('menu')}
      closeLabel={t('closeMenu')}
      skipLabel={t('skip')}
      items={(['venues', 'stats'] as const).map((key) => ({
        href: `/${key}`,
        label: t(key),
        isCurrent: pathname.startsWith(`/${key}`),
      }))}
      actions={actions}
    >
      <div className="max-w-5xl">{children}</div>
    </AppShell>
  );
}
