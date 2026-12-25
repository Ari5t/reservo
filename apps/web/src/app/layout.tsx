import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages, getTranslations } from 'next-intl/server';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import 'solune-ui/styles.css';
import { LocaleProvider } from '../components/locale-provider';
import { ToastRegion } from '../components/solune';
import { SiteHeader } from '../components/site-header';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta');
  return {
    title: { default: t('title'), template: `%s | ${t('title')}` },
    description: t('description'),
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [locale, messages, t, incoming] = await Promise.all([
    getLocale(),
    getMessages(),
    getTranslations('toast'),
    headers(),
  ]);
  // Set by the proxy on widget pages only: no site chrome there, and the theme is the owner's.
  const widgetTheme = incoming.get('x-embed-theme');
  return (
    <html lang={locale} data-theme={widgetTheme ?? undefined}>
      <body>
        <NextIntlClientProvider messages={messages}>
          <LocaleProvider locale={locale}>
            {widgetTheme ? (
              children
            ) : (
              <>
                <SiteHeader />
                <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
                <ToastRegion aria-label={t('region')} closeLabel={t('close')} />
              </>
            )}
          </LocaleProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
