import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { signOutAction } from '../server/auth-actions';
import { currentRole } from '../server/gateway';
import { Button } from './solune';

export async function SiteHeader() {
  const t = await getTranslations('header');
  const owner = (await currentRole()) === 'owner';
  return (
    <header className="border-b border-border">
      <nav
        aria-label={t('navigation')}
        className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-3"
      >
        <span className="font-display text-2xl font-semibold">{t('brand')}</span>
        {/* Anyone else signs out from the forbidden page. */}
        {owner && (
          <ul className="m-0 flex list-none items-center gap-4 p-0">
            <li>
              <Link href="/venues" className="text-muted hover:text-text">
                {t('venues')}
              </Link>
            </li>
            <li>
              <Link href="/stats" className="text-muted hover:text-text">
                {t('stats')}
              </Link>
            </li>
            <li>
              <form action={signOutAction}>
                <Button type="submit" variant="secondary">
                  {t('signOut')}
                </Button>
              </form>
            </li>
          </ul>
        )}
      </nav>
    </header>
  );
}
