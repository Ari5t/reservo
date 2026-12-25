import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import 'solune-ui/styles.css';
import { LocaleProvider } from '../components/locale-provider';
import { ToastRegion } from '../components/solune';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta');
  return {
    title: { default: t('title'), template: `%s | ${t('title')}` },
    robots: { index: false, follow: false },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [locale, messages, t] = await Promise.all([
    getLocale(),
    getMessages(),
    getTranslations('toasts'),
  ]);
  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider messages={messages}>
          <LocaleProvider locale={locale}>
            {children}
            <ToastRegion aria-label={t('region')} closeLabel={t('close')} />
          </LocaleProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
