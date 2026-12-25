import type { Key } from 'react-aria-components';
import {
  Button,
  FieldError,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select as AriaSelect,
  SelectValue,
  Text,
} from 'react-aria-components';
import { Check, ChevronDown } from '../icons';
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
  description?: string;
  /** Shown, and linked to the control, when the field is invalid. */
  errorMessage?: string;
  isInvalid?: boolean;
  isRequired?: boolean;
}

export function Select({
  label,
  options,
  placeholder,
  description,
  errorMessage,
  ...props
}: SelectProps) {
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
        <ChevronDown />
      </Button>
      {description && (
        <Text slot="description" className={field['description']}>
          {description}
        </Text>
      )}
      <FieldError className={field['error']}>{errorMessage}</FieldError>
      <Popover className={styles['popover']}>
        <ListBox className={styles['list']}>
          {options.map((o) => (
            <ListBoxItem key={o.key} id={o.key} textValue={o.label} className={styles['item']}>
              {({ isSelected }) => (
                <>
                  {o.label}
                  {isSelected && <Check />}
                </>
              )}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}
