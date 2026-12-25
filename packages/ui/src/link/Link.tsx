import type { ReactNode } from 'react';
import { Link as AriaLink } from 'react-aria-components';
import button from '../button/Button.module.css';
import styles from './Link.module.css';

export interface LinkProps {
  href: string;
  children: ReactNode;
  /** `button` looks like a secondary button and stays a link. */
  appearance?: 'inline' | 'quiet' | 'button';
  /** Accessible name, when the visible text is not enough. */
  'aria-label'?: string;
}

export function Link({ appearance = 'inline', ...props }: LinkProps) {
  const className =
    appearance === 'button'
      ? `${button['button']} ${button['secondary']} ${styles['button']}`
      : `${styles['link']} ${styles[appearance]}`;
  return <AriaLink {...props} className={className} />;
}
