'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { withParams } from '../lib/cursors';
import { Select } from './solune';

const ALL = '__all__';

export function CategoryFilter({
  categories,
  selected,
}: {
  categories: string[];
  selected?: string;
}) {
  const t = useTranslations('search');
  const router = useRouter();
  return (
    <Select
      label={t('category')}
      selectedKey={selected ?? ALL}
      options={[
        { key: ALL, label: t('allCategories') },
        ...categories.map((c) => ({ key: c, label: c })),
      ]}
      onSelectionChange={(key) =>
        router.push(withParams('/', { category: key === ALL ? undefined : String(key) }))
      }
    />
  );
}
