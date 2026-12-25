import type { Key } from 'react-aria-components';
import {
  Button,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select as AriaSelect,
  SelectValue,
} from 'react-aria-components';
import field from '../field/Field.module.css';
import styles from './Select.module.css';

export interface SelectOption {
  key: string;
  label: string;
  isDisabled?: boolean;
}

export interface SelectProps {
  label: string;
  options: SelectOption[];
  placeholder?: string;
  selectedKey?: Key | null;
  defaultSelectedKey?: Key;
  onSelectionChange?: (key: Key | null) => void;
  isDisabled?: boolean;
  name?: string;
}

export function Select({ label, options, placeholder, ...props }: SelectProps) {
  return (
    <AriaSelect
      {...props}
      placeholder={placeholder}
      disabledKeys={options.filter((o) => o.isDisabled).map((o) => o.key)}
      className={`${field['field']} ${field['wide']}`}
    >
      <Label className={field['label']}>{label}</Label>
      <Button className={`${field['box']} ${styles['trigger']}`}>
        <SelectValue />
        <span aria-hidden="true">▾</span>
      </Button>
      <Popover className={styles['popover']}>
        <ListBox className={styles['list']}>
          {options.map((o) => (
            <ListBoxItem key={o.key} id={o.key} textValue={o.label} className={styles['item']}>
              {({ isSelected }) => (
                <>
                  {o.label}
                  {isSelected && <span aria-hidden="true">✓</span>}
                </>
              )}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}
