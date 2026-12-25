import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

/** The frame of the pages without navigation: the brand, and the content in the middle. */
export function PlainPage({ children }: { children: ReactNode }) {
  const t = useTranslations('header');
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border bg-surface px-4 py-3 font-display text-xl font-semibold">
        {t('brand')}
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
