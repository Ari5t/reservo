import type { ReactNode } from 'react';
import { Link as AriaLink } from 'react-aria-components';
import button from '../button/Button.module.css';
import styles from './Link.module.css';

export interface LinkProps {
  href: string;
  children: ReactNode;
  /** `button` looks like a secondary button and stays a link. */
  appearance?: 'inline' | 'quiet' | 'button';
  /** Passed to the app's router with `href`, for example to keep the scroll position. */
  routerOptions?: Record<string, unknown>;
  /** Accessible name, when the visible text is not enough. */
  'aria-label'?: string;
}

export function Link({ appearance = 'inline', routerOptions, ...props }: LinkProps) {
  const className =
    appearance === 'button'
      ? `${button['button']} ${button['secondary']} ${styles['button']}`
      : `${styles['link']} ${styles[appearance]}`;
  // `object`, because React Aria types the options as `never` until an app declares its router's.
  return <AriaLink {...props} {...({ routerOptions } as object)} className={className} />;
}
