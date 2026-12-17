import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

export default async function NotFound() {
  const t = await getTranslations('notFound');
  return (
    <>
      <h1 className="mb-2 mt-0 text-2xl font-bold">{t('title')}</h1>
      <p className="mt-0">{t('body')}</p>
      <Link href="/">{t('home')}</Link>
    </>
  );
}
