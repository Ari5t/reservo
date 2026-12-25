import { useRef, useState, type ReactNode } from 'react';
import { Dialog, DialogTrigger, Link, Modal, ModalOverlay } from 'react-aria-components';
import { IconButton } from '../icon-button/IconButton';
import { Close, Menu } from '../icons';
import type { NavItem } from '../nav-tabs/NavTabs';
import styles from './AppShell.module.css';

export interface AppShellProps {
  /** Product name or logo. */
  brand: ReactNode;
  /** Accessible name of the navigation, already translated. */
  navLabel: string;
  items: NavItem[];
  /** Account controls and the like, at the end of the top bar. */
  actions?: ReactNode;
  children: ReactNode;
  menuLabel?: string;
  closeLabel?: string;
  skipLabel?: string;
}

function NavList({ items, onChoose }: { items: NavItem[]; onChoose?: () => void }) {
  return (
    <ul className={styles['list']}>
      {items.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            aria-current={item.isCurrent ? 'page' : undefined}
            className={styles['item']!}
            onPress={onChoose}
          >
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function AppShell({
  brand,
  navLabel,
  items,
  actions,
  children,
  menuLabel = 'Menu',
  closeLabel = 'Close',
  skipLabel = 'Skip to content',
}: AppShellProps) {
  const [open, setOpen] = useState(false);
  const main = useRef<HTMLElement>(null);
  return (
    <div className={styles['shell']}>
      {/* A plain anchor, so an app router does not take over; focus is moved by hand because a `<base>` turns `#main` into a page load. */}
      <a
        href="#main"
        className={styles['skip']}
        onClick={(event) => {
          event.preventDefault();
          main.current?.focus();
        }}
      >
        {skipLabel}
      </a>
      <header className={styles['bar']}>
        <div className={styles['toggle']}>
          <DialogTrigger isOpen={open} onOpenChange={setOpen}>
            <IconButton label={menuLabel}>
              <Menu />
            </IconButton>
            <ModalOverlay isDismissable className={styles['overlay']}>
              <Modal className={styles['panel']}>
                <Dialog aria-label={navLabel} className={styles['dialog']}>
                  <div className={styles['close']}>
                    <IconButton label={closeLabel} onPress={() => setOpen(false)}>
                      <Close />
                    </IconButton>
                  </div>
                  <nav aria-label={navLabel}>
                    <NavList items={items} onChoose={() => setOpen(false)} />
                  </nav>
                </Dialog>
              </Modal>
            </ModalOverlay>
          </DialogTrigger>
        </div>
        <div className={styles['brand']}>{brand}</div>
        {actions && <div className={styles['actions']}>{actions}</div>}
      </header>
      <nav aria-label={navLabel} className={styles['side']}>
        <NavList items={items} />
      </nav>
      <main ref={main} id="main" tabIndex={-1} className={styles['main']}>
        {children}
      </main>
    </div>
  );
}
