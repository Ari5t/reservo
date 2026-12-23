import { cookies } from 'next/headers';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { currentRole } from '../server/gateway';
import { signOutAction } from '../server/auth-actions';
import { ACCESS_COOKIE } from '../server/session';
import { Button } from './solune';

export async function SiteHeader() {
  const t = await getTranslations('header');
  const signedIn = (await cookies()).has(ACCESS_COOKIE);
  const isOwner = (await currentRole()) === 'owner';
  return (
    <header className="border-b border-border">
      <nav
        aria-label={t('navigation')}
        className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-3"
      >
        <Link href="/" className="font-display text-2xl font-semibold text-text">
          {t('brand')}
        </Link>
        <ul className="m-0 flex list-none items-center gap-4 p-0">
          {signedIn ? (
            <>
              {/* Owners have no bookings of their own; their page is the dashboard. */}
              <li>
                {isOwner ? (
                  <Link href="/dashboard" className="text-muted hover:text-text">
                    {t('dashboard')}
                  </Link>
                ) : (
                  <Link href="/bookings" className="text-muted hover:text-text">
                    {t('myBookings')}
                  </Link>
                )}
              </li>
              <li>
                <form action={signOutAction}>
                  <Button type="submit" variant="secondary">
                    {t('signOut')}
                  </Button>
                </form>
              </li>
            </>
          ) : (
            <>
              <li>
                <Link href="/login" className="text-muted hover:text-text">
                  {t('signIn')}
                </Link>
              </li>
              <li>
                <Link href="/register" className="text-muted hover:text-text">
                  {t('signUp')}
                </Link>
              </li>
            </>
          )}
        </ul>
      </nav>
    </header>
  );
}
