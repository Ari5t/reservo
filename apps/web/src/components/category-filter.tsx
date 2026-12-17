'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { withParams } from '../lib/cursors';
import { ChipGroup } from './solune';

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
    <ChipGroup
      label={t('category')}
      selectedKey={selected ?? ALL}
      chips={[
        { key: ALL, label: t('allCategories') },
        ...categories.map((c) => ({ key: c, label: c })),
      ]}
      onSelectionChange={(key) =>
        router.push(withParams('/', { category: key === ALL ? undefined : key }))
      }
    />
  );
}
