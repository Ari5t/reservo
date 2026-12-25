'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

const sections = ['', 'courts', 'services', 'schedule', 'bookings', 'widget'] as const;

export function VenueNav({ venueId, archived }: { venueId: string; archived: boolean }) {
  const t = useTranslations('sections');
  const pathname = usePathname();
  const base = `/venues/${venueId}`;
  return (
    <nav aria-label={t('label')} className="mb-6 border-b border-border pb-3">
      <ul className="m-0 flex list-none flex-wrap gap-4 p-0">
        {sections
          .filter((s) => !archived || s !== 'widget')
          .map((section) => {
            const href = section ? `${base}/${section}` : base;
            const current = section ? pathname.startsWith(href) : pathname === href;
            return (
              <li key={section}>
                <Link
                  href={href}
                  aria-current={current ? 'page' : undefined}
                  className={current ? 'font-semibold' : ''}
                >
                  {t(section || 'overview')}
                </Link>
              </li>
            );
          })}
      </ul>
    </nav>
  );
}
