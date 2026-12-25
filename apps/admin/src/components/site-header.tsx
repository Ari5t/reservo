import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { isStaff, manageableRoles } from '../lib/permissions';
import { signOutAction } from '../server/auth-actions';
import { currentRole } from '../server/gateway';
import { Button } from './solune';

export async function SiteHeader() {
  const t = await getTranslations('header');
  const role = await currentRole();
  const links = [
    { href: '/venues', label: t('venues') },
    ...(manageableRoles(role).length
      ? [
          { href: '/users', label: t('users') },
          { href: '/staff', label: t('staff') },
        ]
      : []),
    { href: '/stats', label: t('stats') },
  ];
  return (
    <header className="border-b border-border">
      <nav
        aria-label={t('navigation')}
        className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-3"
      >
        <span className="font-display text-2xl font-semibold">{t('brand')}</span>
        {/* Anyone else signs out from the forbidden page. */}
        {isStaff(role) && (
          <ul className="m-0 flex list-none flex-wrap items-center gap-4 p-0">
            {links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-muted hover:text-text">
                  {link.label}
                </Link>
              </li>
            ))}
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
