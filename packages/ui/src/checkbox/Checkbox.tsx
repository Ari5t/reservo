import {
  Checkbox as AriaCheckbox,
  type CheckboxProps as AriaCheckboxProps,
} from 'react-aria-components';
import styles from './Checkbox.module.css';

export interface CheckboxProps extends Pick<
  AriaCheckboxProps,
  'isSelected' | 'defaultSelected' | 'onChange' | 'isDisabled' | 'name' | 'value' | 'children'
> {
  /** The visible label; the whole label is the hit target. */
  children: string;
}

export function Checkbox(props: CheckboxProps) {
  return (
    <AriaCheckbox {...props} className={styles['check']}>
      <span className={styles['box']} aria-hidden="true">
        <svg viewBox="0 0 12 12" width="12" height="12" fill="none" strokeWidth="2">
          <path d="M2 6.5 5 9.5 10 3" />
        </svg>
      </span>
      {props.children}
    </AriaCheckbox>
  );
}
