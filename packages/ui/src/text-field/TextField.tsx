import { useState } from 'react';
import {
  FieldError,
  Input,
  Label,
  Text,
  ToggleButton,
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
} from 'react-aria-components';
import field from '../field/Field.module.css';
import styles from './TextField.module.css';

export interface TextFieldProps extends Pick<
  AriaTextFieldProps,
  | 'value'
  | 'defaultValue'
  | 'onChange'
  | 'type'
  | 'name'
  | 'autoComplete'
  | 'isDisabled'
  | 'isRequired'
  | 'isInvalid'
  | 'isReadOnly'
> {
  label: string;
  description?: string;
  /** Shown, and linked to the input, when the field is invalid. */
  errorMessage?: string;
  /** With `hidePasswordLabel` and `type="password"`, adds a button that reveals the typed text. */
  showPasswordLabel?: string;
  hidePasswordLabel?: string;
}

export function TextField({
  label,
  description,
  errorMessage,
  showPasswordLabel,
  hidePasswordLabel,
  ...props
}: TextFieldProps) {
  const [shown, setShown] = useState(false);
  const canReveal = props.type === 'password' && showPasswordLabel && hidePasswordLabel;
  const input = (
    <Input
      className={`${field['box']} ${styles['input']}`}
      type={canReveal && shown ? 'text' : undefined}
    />
  );
  return (
    <AriaTextField {...props} className={`${field['field']} ${field['wide']}`}>
      <Label className={field['label']}>{label}</Label>
      {canReveal ? (
        <div className={styles['control']}>
          {input}
          <ToggleButton
            className={styles['reveal']}
            isSelected={shown}
            onChange={setShown}
            aria-label={shown ? hidePasswordLabel : showPasswordLabel}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              {shown && <path d="M3 3l18 18" />}
            </svg>
          </ToggleButton>
        </div>
      ) : (
        input
      )}
      {description && (
        <Text slot="description" className={field['description']}>
          {description}
        </Text>
      )}
      <FieldError className={field['error']}>{errorMessage}</FieldError>
    </AriaTextField>
  );
}
