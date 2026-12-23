'use client';

import { useTranslations } from 'next-intl';
import { useActionState, useState } from 'react';
import type { ManagedRole } from '../lib/permissions';
import { createStaffAction, type NewStaffState } from '../server/staff-actions';
import { Button, Select, TextField } from './solune';

export function NewStaffForm({ roles }: { roles: ManagedRole[] }) {
  const t = useTranslations('staff');
  // React resets the form after an action; a new key remounts the fields with what was typed.
  const [answers, setAnswers] = useState(0);
  const [state, formAction, pending] = useActionState<NewStaffState, FormData>(
    async (previous, data) => {
      const answer = await createStaffAction(previous, data);
      setAnswers((n) => n + 1);
      return answer;
    },
    {},
  );
  const emailError = state.error === 'email-taken' ? t('emailTaken') : state.fields?.['email'];
  const passwordError = state.fields?.['password'];
  return (
    <form action={formAction} className="flex max-w-sm flex-col gap-4" noValidate>
      {state.created && (
        <p role="status" className="m-0 text-success">
          {t('created', { email: state.created })}
        </p>
      )}
      {(state.error === 'not-allowed' || state.error === 'unavailable') && (
        <p role="alert" className="m-0 text-danger">
          {t(`errors.${state.error}`)}
        </p>
      )}
      <TextField
        key={`email-${answers}`}
        label={t('email')}
        name="email"
        type="email"
        autoComplete="off"
        defaultValue={state.email ?? ''}
        isRequired
        isInvalid={Boolean(emailError)}
        {...(emailError && { errorMessage: emailError })}
      />
      <TextField
        key={`password-${answers}`}
        label={t('password')}
        name="password"
        type="password"
        autoComplete="new-password"
        description={t('passwordHint')}
        showPasswordLabel={t('showPassword')}
        hidePasswordLabel={t('hidePassword')}
        isRequired
        isInvalid={Boolean(passwordError)}
        {...(passwordError && { errorMessage: passwordError })}
      />
      <Select
        key={`role-${answers}`}
        label={t('role')}
        name="role"
        defaultSelectedKey={state.role ?? 'moderator'}
        options={roles.map((role) => ({ key: role, label: t(`roles.${role}`) }))}
      />
      <Button type="submit" isPending={pending}>
        {t('create')}
      </Button>
    </form>
  );
}
