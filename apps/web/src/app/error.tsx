'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { Button } from '../components/solune';

// The message is fixed on purpose: no stack, no problem body, no gateway detail reaches the page.
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations('error');
  const router = useRouter();
  const [, startTransition] = useTransition();
  return (
    <div role="alert" className="flex flex-col items-start gap-4">
      <h1 className="m-0 font-display text-4xl font-semibold">{t('title')}</h1>
      <p className="m-0">{t('body')}</p>
      <Button
        onPress={() =>
          // The failure came from a server render: fetch it again, then drop the boundary.
          startTransition(() => {
            router.refresh();
            reset();
          })
        }
      >
        {t('retry')}
      </Button>
    </div>
  );
}
