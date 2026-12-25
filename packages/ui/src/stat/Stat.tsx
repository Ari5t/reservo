import type { ReactNode } from 'react';
import styles from './Stat.module.css';

export interface StatProps {
  label: string;
  value: ReactNode;
  hint?: string;
}

export function Stat({ label, value, hint }: StatProps) {
  return (
    <div className={styles['stat']}>
      <dl className={styles['figure']}>
        <dt className={styles['label']}>{label}</dt>
        <dd className={styles['value']}>{value}</dd>
      </dl>
      {hint && <p className={styles['hint']}>{hint}</p>}
    </div>
  );
}
