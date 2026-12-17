import type { Key, ReactNode } from 'react';
import { Tab, TabList, TabPanel, Tabs as AriaTabs } from 'react-aria-components';
import styles from './Tabs.module.css';

export interface TabItem {
  key: string;
  label: string;
  content: ReactNode;
}

export interface TabsProps {
  'aria-label': string;
  items: TabItem[];
  selectedKey?: string;
  defaultSelectedKey?: string;
  onSelectionChange?: (key: string) => void;
}

export function Tabs({ items, onSelectionChange, ...props }: TabsProps) {
  return (
    <AriaTabs
      {...props}
      onSelectionChange={(key: Key) => onSelectionChange?.(String(key))}
      className={styles['tabs']}
    >
      <TabList aria-label={props['aria-label']} className={styles['list']}>
        {items.map((item) => (
          <Tab key={item.key} id={item.key} className={styles['tab']}>
            {item.label}
          </Tab>
        ))}
      </TabList>
      {items.map((item) => (
        <TabPanel key={item.key} id={item.key} className={styles['panel']}>
          {item.content}
        </TabPanel>
      ))}
    </AriaTabs>
  );
}
