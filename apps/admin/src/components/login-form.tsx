'use client';

import { useTranslations } from 'next-intl';
import { useActionState, useRef, useState } from 'react';
import { changePasswordAction, loginAction, type LoginState } from '../server/auth-actions';
import { Button, TextField } from './solune';

export function LoginForm({ next }: { next: string }) {
  const t = useTranslations('auth');
  // The temporary password stays in the browser's memory between the two steps.
  const temporary = useRef('');
  // React resets the form after an action; a new key remounts the email with what was typed.
  const [answers, setAnswers] = useState(0);
  const [state, formAction, pending] = useActionState<LoginState, FormData>(
    async (previous, data) => {
      let answer: LoginState;
      if (previous.changePassword) {
        data.set('email', previous.email ?? '');
        data.set('password', temporary.current);
        answer = await changePasswordAction(data);
      } else {
        temporary.current = String(data.get('password') ?? '');
        answer = await loginAction(data);
      }
      setAnswers((n) => n + 1);
      return answer;
    },
    {},
  );
  const pageError =
    state.error === 'credentials'
      ? t('credentials')
      : state.error === 'not-allowed'
        ? t('notAllowed')
        : state.error === 'unavailable'
          ? t('unavailable')
          : undefined;
  const newPasswordError = state.fields?.['newPassword'];

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {pageError && (
        <p role="alert" className="m-0 text-danger">
          {pageError}
        </p>
      )}
      {state.changePassword ? (
        <>
          <p role="status" className="m-0">
            {t('mustChange', { email: state.email ?? '' })}
          </p>
          <TextField
            key="new-password"
            label={t('newPassword')}
            name="newPassword"
            type="password"
            autoComplete="new-password"
            description={t('passwordHint')}
            showPasswordLabel={t('showPassword')}
            hidePasswordLabel={t('hidePassword')}
            isRequired
            isInvalid={Boolean(newPasswordError)}
            {...(newPasswordError && { errorMessage: newPasswordError })}
          />
        </>
      ) : (
        <>
          <TextField
            key={`email-${answers}`}
            label={t('email')}
            name="email"
            type="email"
            autoComplete="username"
            defaultValue={state.email ?? ''}
            isRequired
          />
          <TextField
            key="password"
            label={t('password')}
            name="password"
            type="password"
            autoComplete="current-password"
            showPasswordLabel={t('showPassword')}
            hidePasswordLabel={t('hidePassword')}
            isRequired
          />
        </>
      )}
      <Button type="submit" size="lg" isPending={pending}>
        {state.changePassword ? t('changeAndSignIn') : t('signIn')}
      </Button>
    </form>
  );
}
