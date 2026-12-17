import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

export default async function Forbidden() {
  const t = await getTranslations('forbidden');
  const home = await getTranslations('notFound');
  return (
    <>
      <h1 className="mb-2 mt-0 font-display text-4xl font-semibold">{t('title')}</h1>
      <p className="mt-0">{t('body')}</p>
      <Link href="/">{home('home')}</Link>
    </>
  );
}
