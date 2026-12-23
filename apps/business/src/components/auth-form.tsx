'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useActionState, useState } from 'react';
import { loginAction, registerAction, type AuthState } from '../server/auth-actions';
import { Button, TextField } from './solune';

export function AuthForm({ mode, next }: { mode: 'login' | 'register'; next: string }) {
  const t = useTranslations('auth');
  const action = mode === 'login' ? loginAction : registerAction;
  // React resets the form after an action; a new key remounts the email with what was typed.
  const [answers, setAnswers] = useState(0);
  const [state, formAction, pending] = useActionState<AuthState, FormData>(
    async (_previous, data) => {
      const answer = await action(data);
      setAnswers((n) => n + 1);
      return answer;
    },
    {},
  );
  const emailError = state.error === 'email-taken' ? t('emailTaken') : state.fields?.['email'];
  const passwordError = state.fields?.['password'];
  const pageError =
    state.error && state.error !== 'email-taken' ? t(`errors.${state.error}`) : undefined;
  const other = mode === 'login' ? 'register' : 'login';

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="mb-4 mt-0 font-display text-4xl font-semibold">
        {mode === 'login' ? t('signInTitle') : t('signUpTitle')}
      </h1>
      <form action={formAction} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="next" value={next} />
        {pageError && (
          <p role="alert" className="m-0 text-danger">
            {pageError}
          </p>
        )}
        <TextField
          key={`email-${answers}`}
          label={t('email')}
          name="email"
          type="email"
          autoComplete="username"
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
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          showPasswordLabel={t('showPassword')}
          hidePasswordLabel={t('hidePassword')}
          isRequired
          isInvalid={Boolean(passwordError)}
          {...(mode === 'register' && { description: t('passwordHint') })}
          {...(passwordError && { errorMessage: passwordError })}
        />
        <Button type="submit" size="lg" isPending={pending}>
          {mode === 'login' ? t('signIn') : t('signUp')}
        </Button>
      </form>
      <p className="mb-0 mt-4 text-sm text-muted">
        {mode === 'login' ? t('noAccount') : t('haveAccount')}{' '}
        <Link href={next === '/' ? `/${other}` : `/${other}?next=${encodeURIComponent(next)}`}>
          {mode === 'login' ? t('signUp') : t('signIn')}
        </Link>
      </p>
    </div>
  );
}
