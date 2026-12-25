import { Switch as AriaSwitch, type SwitchProps as AriaSwitchProps } from 'react-aria-components';
import styles from './Switch.module.css';

export interface SwitchProps extends Pick<
  AriaSwitchProps,
  'isSelected' | 'defaultSelected' | 'onChange' | 'isDisabled' | 'name' | 'value'
> {
  /** The visible label; the whole label is the hit target. */
  children: string;
}

export function Switch({ children, ...props }: SwitchProps) {
  return (
    <AriaSwitch {...props} className={styles['switch']}>
      {/* On and off differ by the thumb's side, not only by color. */}
      <span className={styles['track']} aria-hidden="true">
        <span className={styles['thumb']} />
      </span>
      {children}
    </AriaSwitch>
  );
}
