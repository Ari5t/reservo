import { Link } from '../link/Link';
import styles from './Pagination.module.css';

export interface PageLink {
  href: string;
  label: string;
}

export interface PaginationProps {
  /** Accessible name of the navigation, already translated. */
  'aria-label': string;
  /** Lists use cursors, so there are no page numbers. Leave out what does not apply. */
  first?: PageLink;
  next?: PageLink;
}

export function Pagination({ first, next, ...props }: PaginationProps) {
  if (!first && !next) return null;
  return (
    <nav {...props} className={styles['pagination']}>
      {first && (
        <Link href={first.href} appearance="button">
          {first.label}
        </Link>
      )}
      {next && (
        <Link href={next.href} appearance="button">
          {next.label}
        </Link>
      )}
    </nav>
  );
}
