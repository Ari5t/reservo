import type { ReactNode } from 'react';
import styles from './Card.module.css';

export interface CardProps {
  children: ReactNode;
  /** Decorative picture above the content, for example a drawing. Hidden from assistive technology. */
  cover?: ReactNode;
}

export function Card({ children, cover }: CardProps) {
  return (
    <div className={styles['card']}>
      {cover && (
        <div aria-hidden="true" className={styles['cover']}>
          {cover}
        </div>
      )}
      <div className={styles['body']}>{children}</div>
    </div>
  );
}
