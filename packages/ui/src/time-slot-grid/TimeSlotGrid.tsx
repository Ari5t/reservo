import { ListBox, ListBoxItem, type Key, type Selection } from 'react-aria-components';
import styles from './TimeSlotGrid.module.css';

export interface TimeSlot {
  key: string;
  /** Already formatted by the app, for example "18:00". */
  label: string;
  /** Optional second line, for example a price. */
  secondary?: string;
  isUnavailable?: boolean;
}

export interface TimeSlotGridProps {
  'aria-label': string;
  slots: TimeSlot[];
  selectedKey?: Key | null;
  onSelectionChange?: (key: Key) => void;
  emptyMessage: string;
}

export function TimeSlotGrid({
  slots,
  selectedKey,
  onSelectionChange,
  emptyMessage,
  ...props
}: TimeSlotGridProps) {
  const onChange = (keys: Selection) => {
    const [key] = keys === 'all' ? [] : keys;
    if (key !== undefined) onSelectionChange?.(key);
  };
  return (
    <ListBox
      {...props}
      layout="grid"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={selectedKey == null ? undefined : [selectedKey]}
      onSelectionChange={onChange}
      disabledKeys={slots.filter((s) => s.isUnavailable).map((s) => s.key)}
      renderEmptyState={() => <p className={styles['empty']}>{emptyMessage}</p>}
      className={styles['grid']}
    >
      {slots.map((s) => (
        <ListBoxItem key={s.key} id={s.key} textValue={s.label} className={styles['slot']}>
          <span className={styles['label']}>{s.label}</span>
          {s.secondary && <span className={styles['secondary']}>{s.secondary}</span>}
        </ListBoxItem>
      ))}
    </ListBox>
  );
}
