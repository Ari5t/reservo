import { getTranslations } from 'next-intl/server';

export default async function VenuesPage() {
  const t = await getTranslations('venues');
  return <h1 className="mb-4 mt-0 font-display text-4xl font-semibold">{t('title')}</h1>;
}
