import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Button } from '../components/solune';
import { getConfig } from '../config';
import { isStaff } from '../lib/permissions';
import { signOutAction } from '../server/auth-actions';
import { currentRole } from '../server/gateway';

export default async function Forbidden() {
  const t = await getTranslations('forbidden');
  const staff = isStaff(await currentRole());
  return (
    <>
      <h1 className="mb-2 mt-0 font-display text-4xl font-semibold">
        {staff ? t('roleTitle') : t('appTitle')}
      </h1>
      <p className="mt-0">{staff ? t('roleBody') : t('appBody')}</p>
      {staff ? (
        <Link href="/venues">{t('queue')}</Link>
      ) : (
        <div className="flex items-center gap-4">
          <a href={getConfig().webUrl}>{t('site')}</a>
          <form action={signOutAction}>
            <Button type="submit" variant="secondary">
              {t('signOut')}
            </Button>
          </form>
        </div>
      )}
    </>
  );
}
