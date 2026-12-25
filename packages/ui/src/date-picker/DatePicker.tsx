import {
  Button,
  DateInput,
  DatePicker as AriaDatePicker,
  DateSegment,
  Dialog,
  FieldError,
  Group,
  Label,
  Popover,
  Text,
  type DatePickerProps as AriaDatePickerProps,
  type DateValue,
} from 'react-aria-components';
import { Calendar } from '../calendar/Calendar';
import field from '../field/Field.module.css';
import { CalendarIcon } from '../icons';
import styles from './DatePicker.module.css';

export interface DatePickerProps extends Pick<
  AriaDatePickerProps<DateValue>,
  | 'value'
  | 'defaultValue'
  | 'onChange'
  | 'minValue'
  | 'maxValue'
  | 'isDateUnavailable'
  | 'name'
  | 'isDisabled'
  | 'isRequired'
  | 'isInvalid'
  | 'isReadOnly'
> {
  label: string;
  description?: string;
  /** Shown, and linked to the input, when the field is invalid. */
  errorMessage?: string;
}

export function DatePicker({ label, description, errorMessage, ...props }: DatePickerProps) {
  return (
    <AriaDatePicker {...props} className={`${field['field']} ${field['wide']}`}>
      <Label className={field['label']}>{label}</Label>
      <Group className={`${field['box']} ${styles['group']}`}>
        <DateInput className={`${field['segments']} ${styles['input']}`}>
          {(segment) => <DateSegment segment={segment} className={field['segment']!} />}
        </DateInput>
        <Button className={styles['button']}>
          <CalendarIcon />
        </Button>
      </Group>
      {description && (
        <Text slot="description" className={field['description']}>
          {description}
        </Text>
      )}
      <FieldError className={field['error']}>{errorMessage}</FieldError>
      <Popover className={styles['popover']}>
        <Dialog className={styles['dialog']}>
          <Calendar />
        </Dialog>
      </Popover>
    </AriaDatePicker>
  );
}
