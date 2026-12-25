import type { ReactNode } from 'react';
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components';
import button from '../button/Button.module.css';
import styles from './IconButton.module.css';

export interface IconButtonProps extends Pick<
  AriaButtonProps,
  'onPress' | 'isDisabled' | 'type' | 'autoFocus'
> {
  /** Names the button for assistive technology, already translated. */
  label: string;
  /** The icon, usually an inline SVG. */
  children: ReactNode;
  variant?: 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

export function IconButton({
  label,
  children,
  variant = 'ghost',
  size = 'md',
  ...props
}: IconButtonProps) {
  return (
    <AriaButton
      {...props}
      aria-label={label}
      className={`${button['button']} ${button[variant]} ${button[size] ?? ''} ${styles['icon']}`}
    >
      <span aria-hidden="true" className={styles['glyph']}>
        {children}
      </span>
    </AriaButton>
  );
}
