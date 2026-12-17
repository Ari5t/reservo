import {
  Header,
  ListBox,
  ListBoxItem,
  ListBoxSection,
  type Key,
  type Selection,
} from 'react-aria-components';
import { Badge, type BadgeProps } from '../badge/Badge';
import styles from './TimeSlotGrid.module.css';

export interface TimeSlot {
  key: string;
  /** Already formatted by the app, for example "18:00". */
  label: string;
  /** Optional second line, for example a price. */
  secondary?: string;
  isUnavailable?: boolean;
  /** Peak pricing: shown by border and secondary-line colour, never by the selected fill. */
  isPeak?: boolean;
}

export interface TimeSlotGroup {
  key: string;
  /** Already translated, for example "Evening". */
  label: string;
  badge?: { label: string; tone?: BadgeProps['tone'] };
  slots: TimeSlot[];
}

interface Common {
  'aria-label': string;
  selectedKey?: Key | null;
  onSelectionChange?: (key: Key) => void;
  emptyMessage: string;
}

/** Give a flat list or labelled groups, not both. */
export type TimeSlotGridProps = Common &
  ({ slots: TimeSlot[]; groups?: never } | { groups: TimeSlotGroup[]; slots?: never });

const item = (s: TimeSlot) => (
  <ListBoxItem
    key={s.key}
    id={s.key}
    textValue={s.label}
    className={styles['slot']}
    data-peak={s.isPeak ? '' : undefined}
  >
    <span className={styles['label']}>{s.label}</span>
    {s.secondary && <span className={styles['secondary']}>{s.secondary}</span>}
  </ListBoxItem>
);

export function TimeSlotGrid({
  slots,
  groups,
  selectedKey,
  onSelectionChange,
  emptyMessage,
  ...props
}: TimeSlotGridProps) {
  const onChange = (keys: Selection) => {
    const [key] = keys === 'all' ? [] : keys;
    if (key !== undefined) onSelectionChange?.(key);
  };
  const all = groups ? groups.flatMap((g) => g.slots) : (slots ?? []);
  return (
    <ListBox
      {...props}
      layout="grid"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={selectedKey == null ? undefined : [selectedKey]}
      onSelectionChange={onChange}
      disabledKeys={all.filter((s) => s.isUnavailable).map((s) => s.key)}
      renderEmptyState={() => <p className={styles['empty']}>{emptyMessage}</p>}
      className={styles['grid']}
    >
      {groups
        ? groups.map((g) => (
            <ListBoxSection key={g.key} className={styles['section']}>
              <Header className={styles['header']}>
                {g.label}
                {g.badge && <Badge tone={g.badge.tone}>{g.badge.label}</Badge>}
              </Header>
              {g.slots.map(item)}
            </ListBoxSection>
          ))
        : slots?.map(item)}
    </ListBox>
  );
}
