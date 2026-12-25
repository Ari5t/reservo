import {
  FieldError,
  Label,
  Text,
  TextArea as AriaTextArea,
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
} from 'react-aria-components';
import field from '../field/Field.module.css';
import styles from './TextArea.module.css';

export interface TextAreaProps extends Pick<
  AriaTextFieldProps,
  | 'value'
  | 'defaultValue'
  | 'onChange'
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
  /** Visible lines of text. */
  rows?: number;
}

export function TextArea({ label, description, errorMessage, rows = 3, ...props }: TextAreaProps) {
  return (
    <AriaTextField {...props} className={`${field['field']} ${field['wide']}`}>
      <Label className={field['label']}>{label}</Label>
      <AriaTextArea rows={rows} className={`${field['box']} ${styles['textarea']}`} />
      {description && (
        <Text slot="description" className={field['description']}>
          {description}
        </Text>
      )}
      <FieldError className={field['error']}>{errorMessage}</FieldError>
    </AriaTextField>
  );
}
