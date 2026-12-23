import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Button } from '../components/solune';
import { signOutAction } from '../server/auth-actions';
import { currentRole } from '../server/gateway';

export default async function Forbidden() {
  const t = await getTranslations('forbidden');
  const home = await getTranslations('notFound');
  const role = await currentRole();
  if (!role) {
    return (
      <>
        <h1 className="mb-2 mt-0 font-display text-4xl font-semibold">{t('title')}</h1>
        <p className="mt-0">{t('body')}</p>
        <Link href="/">{home('home')}</Link>
      </>
    );
  }
  const owner = role === 'owner';
  return (
    <>
      <h1 className="mb-2 mt-0 font-display text-4xl font-semibold">
        {owner ? t('playersTitle') : t('ownersTitle')}
      </h1>
      <p className="mt-0">{owner ? t('playersBody') : t('ownersBody')}</p>
      <div className="flex items-center gap-4">
        <Link href={owner ? '/dashboard' : '/'}>{owner ? t('dashboard') : t('findCourt')}</Link>
        <form action={signOutAction}>
          <Button type="submit" variant="secondary">
            {t('signOut')}
          </Button>
        </form>
      </div>
    </>
  );
}
