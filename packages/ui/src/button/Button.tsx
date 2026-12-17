import { useEffect, useRef } from 'react';
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components';
import styles from './Button.module.css';

export interface ButtonProps extends Pick<
  AriaButtonProps,
  'onPress' | 'isDisabled' | 'isPending' | 'children' | 'type' | 'aria-label' | 'autoFocus'
> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg';
}

export function Button({ variant = 'primary', size = 'md', ...props }: ButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  // React Aria announces pending through a live region but does not put aria-busy on the button.
  useEffect(() => {
    if (props.isPending) ref.current?.setAttribute('aria-busy', 'true');
    else ref.current?.removeAttribute('aria-busy');
  }, [props.isPending]);
  return (
    <AriaButton
      {...props}
      ref={ref}
      className={`${styles['button']} ${styles[variant]} ${size === 'lg' ? styles['lg'] : ''}`}
    />
  );
}
