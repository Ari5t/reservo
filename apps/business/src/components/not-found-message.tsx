import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { PageHeader } from './page-header';

export function NotFoundMessage() {
  const t = useTranslations('notFound');
  return (
    <>
      <PageHeader title={t('title')} />
      <p className="mt-0">{t('body')}</p>
      <Link href="/venues">{t('home')}</Link>
    </>
  );
}
