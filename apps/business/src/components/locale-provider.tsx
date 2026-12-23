'use client';

import type { ReactNode } from 'react';
import { I18nProvider } from 'react-aria-components';

/** React Aria otherwise formats month and weekday names in the browser's language, not the page's. */
export function LocaleProvider({ locale, children }: { locale: string; children: ReactNode }) {
  return <I18nProvider locale={locale}>{children}</I18nProvider>;
}
