import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import 'solune-ui/styles.css';
import { LocaleProvider } from '../components/locale-provider';
import { SiteHeader } from '../components/site-header';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta');
  return {
    title: { default: t('title'), template: `%s | ${t('title')}` },
    robots: { index: false, follow: false },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);
  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider messages={messages}>
          <LocaleProvider locale={locale}>
            <SiteHeader />
            <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
          </LocaleProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
