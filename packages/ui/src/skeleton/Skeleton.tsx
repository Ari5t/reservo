import type { CSSProperties } from 'react';
import styles from './Skeleton.module.css';

export interface SkeletonProps {
  /** Any CSS length, for example `8rem`. Defaults to the full width. */
  width?: string;
  height?: string;
}

export function Skeleton({ width, height }: SkeletonProps) {
  const style: CSSProperties = { width, height };
  return <div aria-hidden="true" className={styles['skeleton']} style={style} />;
}
