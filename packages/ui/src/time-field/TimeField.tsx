import type { Time } from '@internationalized/date';
import {
  DateInput,
  DateSegment,
  FieldError,
  Label,
  Text,
  TimeField as AriaTimeField,
  type TimeFieldProps as AriaTimeFieldProps,
} from 'react-aria-components';
import field from '../field/Field.module.css';
import styles from './TimeField.module.css';

export interface TimeFieldProps extends Pick<
  AriaTimeFieldProps<Time>,
  | 'value'
  | 'defaultValue'
  | 'onChange'
  | 'hourCycle'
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

export function TimeField({ label, description, errorMessage, ...props }: TimeFieldProps) {
  return (
    <AriaTimeField {...props} className={`${field['field']} ${styles['time']}`}>
      <Label className={`${field['label']} ${styles['label']}`}>{label}</Label>
      <DateInput className={`${field['box']} ${field['segments']}`}>
        {(segment) => <DateSegment segment={segment} className={field['segment']!} />}
      </DateInput>
      {description && (
        <Text slot="description" className={field['description']}>
          {description}
        </Text>
      )}
      <FieldError className={field['error']}>{errorMessage}</FieldError>
    </AriaTimeField>
  );
}
