'use client';

import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { I18nProvider, RouterProvider } from 'react-aria-components';

declare module 'react-aria-components' {
  interface RouterConfig {
    routerOptions: NonNullable<Parameters<ReturnType<typeof useRouter>['push']>[1]>;
  }
}

/**
 * React Aria otherwise formats month and weekday names in the browser's language, not the page's,
 * and its links would load a new document instead of using the app's router.
 */
export function LocaleProvider({ locale, children }: { locale: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <I18nProvider locale={locale}>
      <RouterProvider navigate={(href, options) => router.push(href, options)}>
        {children}
      </RouterProvider>
    </I18nProvider>
  );
}
