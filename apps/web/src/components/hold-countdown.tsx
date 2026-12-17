'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

const pad = (n: number) => String(n).padStart(2, '0');

/** Time left on the hold; when it runs out the page re-renders and leaves the payment step. */
export function HoldCountdown({ expiresAt }: { expiresAt: string }) {
  const t = useTranslations('pay');
  const router = useRouter();
  const end = Date.parse(expiresAt);
  // Null on the server and the first client render: the clock differs between them.
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [end]);

  useEffect(() => {
    if (left === 0) router.refresh();
  }, [left, router]);

  if (left === null) return <p className="m-0">&nbsp;</p>;
  return (
    <p className="m-0">
      {left === 0 ? (
        t('holdEnded')
      ) : (
        <>
          {t('timeLeft')}{' '}
          <time className="font-display text-xl font-semibold">{`${pad(Math.floor(left / 60))}:${pad(left % 60)}`}</time>
        </>
      )}
    </p>
  );
}
