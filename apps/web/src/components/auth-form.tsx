'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import type { AuthFormState } from '../server/auth-actions';
import { Button, TextField } from './solune';

interface AuthFormProps {
  mode: 'login' | 'register';
  action: (previous: AuthFormState, data: FormData) => Promise<AuthFormState>;
  /** Sanitized path to return to after signing in. */
  next?: string;
}

export function AuthForm({ mode, action, next }: AuthFormProps) {
  const t = useTranslations('auth');
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(action, {});
  const emailError = state.error === 'email-taken' ? t('emailTaken') : state.fields?.['email'];
  const passwordError = state.fields?.['password'];
  const pageError =
    state.error === 'credentials'
      ? t('credentials')
      : state.error === 'unavailable'
        ? t('unavailable')
        : state.error === 'signed-up-sign-in-failed'
          ? t('signedUpSignInFailed')
          : undefined;

  return (
    <form action={formAction} className="flex max-w-sm flex-col gap-4" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      {pageError && (
        <p role="alert" className="m-0 text-danger">
          {pageError}
        </p>
      )}
      <TextField
        key={`email-${state.email ?? ''}`}
        label={t('email')}
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={state.email ?? ''}
        isRequired
        isInvalid={Boolean(emailError)}
        {...(emailError && { errorMessage: emailError })}
      />
      <TextField
        label={t('password')}
        name="password"
        type="password"
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        isRequired
        isInvalid={Boolean(passwordError)}
        {...(mode === 'register' && { description: t('passwordHint') })}
        {...(passwordError && { errorMessage: passwordError })}
      />
      <Button type="submit" isPending={pending}>
        {mode === 'login' ? t('signIn') : t('signUp')}
      </Button>
      <p className="m-0">
        {mode === 'login' ? (
          <>
            {t('noAccount')} <Link href="/register">{t('signUp')}</Link>
          </>
        ) : (
          <>
            {t('haveAccount')} <Link href="/login">{t('signIn')}</Link>
          </>
        )}
      </p>
    </form>
  );
}
