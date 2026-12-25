import { Link } from 'react-aria-components';
import styles from './NavTabs.module.css';

export interface NavItem {
  href: string;
  label: string;
  /** The app decides which page is current; the kit knows no router. */
  isCurrent?: boolean;
}

export interface NavTabsProps {
  /** Accessible name of the navigation, already translated. */
  'aria-label': string;
  items: NavItem[];
}

export function NavTabs({ items, ...props }: NavTabsProps) {
  return (
    <nav {...props} className={styles['nav']}>
      <ul className={styles['list']}>
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.isCurrent ? 'page' : undefined}
              className={styles['tab']!}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
