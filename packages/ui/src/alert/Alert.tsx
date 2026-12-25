import type { ReactNode } from 'react';
import { DangerIcon, InfoIcon, SuccessIcon, WarningIcon } from '../icons';
import styles from './Alert.module.css';

const icons = { info: InfoIcon, success: SuccessIcon, warning: WarningIcon, danger: DangerIcon };

export interface AlertProps {
  tone?: 'info' | 'success' | 'warning' | 'danger';
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
}

/**
 * `danger` is announced at once, other tones politely. A polite region added together with its text
 * may not be announced by every screen reader: keep it mounted when the announcement matters.
 */
export function Alert({ tone = 'info', title, children, action }: AlertProps) {
  const Icon = icons[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`${styles['alert']} ${styles[tone]}`}
    >
      <span className={styles['icon']}>
        <Icon />
      </span>
      <div className={styles['content']}>
        {title && <p className={styles['title']}>{title}</p>}
        {children && <div>{children}</div>}
      </div>
      {action && <div className={styles['action']}>{action}</div>}
    </div>
  );
}
