import { useId } from 'react';
import { Label, ToggleButton, ToggleButtonGroup, type Selection } from 'react-aria-components';
import styles from './ChipGroup.module.css';

export interface Chip {
  key: string;
  /** Already translated. A disabled chip should say why in its label. */
  label: string;
  isDisabled?: boolean;
}

export interface ChipGroupProps {
  label: string;
  chips: Chip[];
  selectedKey?: string;
  defaultSelectedKey?: string;
  onSelectionChange?: (key: string) => void;
}

export function ChipGroup({
  label,
  chips,
  selectedKey,
  defaultSelectedKey,
  onSelectionChange,
}: ChipGroupProps) {
  const labelId = useId();
  const onChange = (keys: Selection) => {
    const [key] = keys === 'all' ? [] : keys;
    if (key !== undefined) onSelectionChange?.(String(key));
  };
  return (
    <div className={styles['group']}>
      <Label id={labelId} className={styles['label']}>
        {label}
      </Label>
      <ToggleButtonGroup
        aria-labelledby={labelId}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={selectedKey === undefined ? undefined : [selectedKey]}
        defaultSelectedKeys={defaultSelectedKey === undefined ? undefined : [defaultSelectedKey]}
        onSelectionChange={onChange}
        className={styles['chips']}
      >
        {chips.map((c) => (
          <ToggleButton key={c.key} id={c.key} isDisabled={c.isDisabled} className={styles['chip']}>
            {c.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </div>
  );
}
