import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Button } from '../components/solune';
import { getConfig } from '../config';
import { signOutAction } from '../server/auth-actions';
import { currentRole } from '../server/gateway';

/** A player page opened by an account that is not a player's. */
export default async function Forbidden() {
  const t = await getTranslations('forbidden');
  const home = await getTranslations('notFound');
  const signedIn = Boolean(await currentRole());
  return (
    <>
      <h1 className="mb-2 mt-0 font-display text-4xl font-semibold">{t('title')}</h1>
      <p className="mt-0">{t('body')}</p>
      {signedIn ? (
        <div className="flex items-center gap-4">
          <a href={getConfig().businessUrl}>{t('business')}</a>
          <form action={signOutAction}>
            <Button type="submit" variant="secondary">
              {t('signOut')}
            </Button>
          </form>
        </div>
      ) : (
        <Link href="/">{home('home')}</Link>
      )}
    </>
  );
}
