'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from './solune';

/** Opens Reservo in a popup from the visitor's own click; a blocked popup leaves a link. */
export function BookButton({
  href,
  label,
  isDisabled = false,
  'aria-label': ariaLabel,
}: {
  /** Absent only while nothing is chosen. */
  href: string | undefined;
  label: string;
  isDisabled?: boolean;
  'aria-label'?: string;
}) {
  const t = useTranslations('widget');
  // The address the popup was refused for, so the link goes away with another choice.
  const [blocked, setBlocked] = useState<string>();
  return (
    <div>
      <Button
        size="lg"
        isDisabled={isDisabled}
        {...(ariaLabel && { 'aria-label': ariaLabel })}
        onPress={() => {
          if (!href) return;
          // Each opens its own window, so its opener is the widget that was pressed.
          const popup = window.open(href, '_blank', 'popup,width=480,height=760');
          setBlocked(popup ? undefined : href);
        }}
      >
        {label}
      </Button>
      {blocked && blocked === href && (
        <p className="mb-0 mt-2">
          {/* `opener` keeps the way back to the widget. */}
          <a href={href} target="_blank" rel="opener">
            {t('openInTab')}
          </a>
        </p>
      )}
    </div>
  );
}
