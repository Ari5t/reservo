import { useTranslations } from 'next-intl';

/** The category as a word; one set through the API without a translation shows as it is. */
export function CategoryName({ category }: { category: string }) {
  const t = useTranslations('venueForm.categories');
  const key = category as 'padel';
  return t.has(key) ? t(key) : category;
}
