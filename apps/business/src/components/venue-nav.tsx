'use client';

import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { NavTabs } from './solune';

const sections = ['', 'courts', 'services', 'schedule', 'bookings', 'widget'] as const;

export function VenueNav({ venueId, archived }: { venueId: string; archived: boolean }) {
  const t = useTranslations('sections');
  const pathname = usePathname();
  const base = `/venues/${venueId}`;
  const row = useRef<HTMLDivElement>(null);
  // On a phone the tabs scroll sideways: the current one must not start out of view.
  useEffect(() => {
    const current = row.current?.querySelector('[aria-current="page"]');
    current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [pathname]);
  return (
    <div ref={row} className="mb-6">
      <NavTabs
        aria-label={t('label')}
        items={sections
          .filter((s) => !archived || s !== 'widget')
          .map((section) => {
            const href = section ? `${base}/${section}` : base;
            return {
              href,
              label: t(section || 'overview'),
              isCurrent: section ? pathname.startsWith(href) : pathname === href,
            };
          })}
      />
    </div>
  );
}
