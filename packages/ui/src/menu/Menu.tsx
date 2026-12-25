import type { ReactNode } from 'react';
import { Menu as AriaMenu, MenuItem, MenuTrigger, Popover } from 'react-aria-components';
import styles from './Menu.module.css';

export interface MenuAction {
  key: string;
  label: string;
  isDisabled?: boolean;
  isDanger?: boolean;
}

export interface MenuProps {
  /** The element that opens the menu: a `Button` or an `IconButton`. It names the menu. */
  trigger: ReactNode;
  items: MenuAction[];
  onAction: (key: string) => void;
}

export function Menu({ trigger, items, onAction }: MenuProps) {
  return (
    <MenuTrigger>
      {trigger}
      <Popover className={styles['popover']}>
        <AriaMenu
          className={styles['menu']}
          disabledKeys={items.filter((i) => i.isDisabled).map((i) => i.key)}
          onAction={(key) => onAction(String(key))}
        >
          {items.map((item) => (
            <MenuItem
              key={item.key}
              id={item.key}
              textValue={item.label}
              className={`${styles['item']} ${item.isDanger ? styles['danger'] : ''}`}
            >
              {item.label}
            </MenuItem>
          ))}
        </AriaMenu>
      </Popover>
    </MenuTrigger>
  );
}
