import { getTranslations } from 'next-intl/server';
import { Button } from '../components/solune';
import { getConfig } from '../config';
import { signOutAction } from '../server/auth-actions';

export default async function Forbidden() {
  const t = await getTranslations('forbidden');
  return (
    <>
      <h1 className="mb-2 mt-0 font-display text-4xl font-semibold">{t('title')}</h1>
      <p className="mt-0">{t('body')}</p>
      <div className="flex items-center gap-4">
        <a href={getConfig().webUrl}>{t('site')}</a>
        <form action={signOutAction}>
          <Button type="submit" variant="secondary">
            {t('signOut')}
          </Button>
        </form>
      </div>
    </>
  );
}
