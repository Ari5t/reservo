'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useActionState, useState } from 'react';
import { withParams } from '../lib/cursors';
import { loginAction, registerAction, type AuthFormState } from '../server/auth-actions';
import type { BookingContext } from '../server/booking-context';
import { CourtCover } from './court-cover';
import { Button, Tabs, TextField } from './solune';

type Mode = 'login' | 'register';

interface AuthPanelProps {
  initialMode: Mode;
  /** Sanitized path to return to after signing in. */
  next: string;
  /** Made at render; the hold right after signing in repeats it on a double submit. */
  idempotencyKey: string;
  context?: BookingContext;
}

interface FormProps {
  mode: Mode;
  next: string;
  idempotencyKey: string;
  holding: boolean;
  email: string;
  onEmail: (email: string) => void;
  onSwitch: () => void;
}

function AuthForm({ mode, next, idempotencyKey, holding, email, onEmail, onSwitch }: FormProps) {
  const t = useTranslations('auth');
  const action = mode === 'login' ? loginAction : registerAction;
  // React resets the form after an action, which would clear the email field. A new key after
  // each answer remounts it with the typed email as its default.
  const [answers, setAnswers] = useState(0);
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(
    async (previous, data) => {
      const answer = await action(previous, data);
      setAnswers((n) => n + 1);
      return answer;
    },
    {},
  );
  const emailError = state.error === 'email-taken' ? t('emailTaken') : state.fields?.['email'];
  const passwordError = state.fields?.['password'];
  const pageError =
    state.error === 'credentials'
      ? t('credentials')
      : state.error === 'not-allowed'
        ? t('notAllowed')
        : state.error === 'unavailable'
          ? t('unavailable')
          : state.error === 'signed-up-sign-in-failed'
            ? t('signedUpSignInFailed')
            : undefined;
  const label =
    mode === 'login'
      ? holding
        ? t('signInAndHold')
        : t('signIn')
      : holding
        ? t('signUpAndHold')
        : t('signUp');

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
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
        autoComplete="email"
        defaultValue={email}
        onChange={onEmail}
        isRequired
        isInvalid={Boolean(emailError)}
        {...(emailError && { errorMessage: emailError })}
      />
      <TextField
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
        {label}
      </Button>
      <p className="m-0 text-sm text-muted">
        {mode === 'login' ? t('noAccount') : t('haveAccount')}{' '}
        <button
          type="button"
          onClick={onSwitch}
          className="cursor-pointer border-0 bg-transparent p-0 text-sm text-accent underline"
        >
          {mode === 'login' ? t('signUp') : t('signIn')}
        </button>
      </p>
    </form>
  );
}

export function AuthPanel({ initialMode, next, idempotencyKey, context }: AuthPanelProps) {
  const t = useTranslations('auth');
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  // Shared by both tabs, so switching keeps what was typed.
  const [email, setEmail] = useState('');

  const select = (key: string) => {
    const chosen: Mode = key === 'register' ? 'register' : 'login';
    setMode(chosen);
    router.replace(
      withParams('/login', {
        mode: chosen === 'register' ? 'register' : undefined,
        next: next === '/' ? undefined : next,
      }),
      { scroll: false },
    );
  };
  const form = (m: Mode) => (
    <AuthForm
      mode={m}
      next={next}
      idempotencyKey={idempotencyKey}
      holding={Boolean(context)}
      email={email}
      onEmail={setEmail}
      onSwitch={() => select(m === 'login' ? 'register' : 'login')}
    />
  );

  return (
    <div className="mx-auto grid max-w-3xl overflow-hidden rounded-lg border border-border bg-surface lg:grid-cols-[2fr_3fr]">
      <section className="bg-accent text-accent-text">
        <CourtCover category={context?.category ?? 'padel'} />
        <div className="p-6">
          {context ? (
            <>
              <h1 className="m-0 font-display text-3xl font-semibold">{context.venue}</h1>
              <p className="my-2 font-display text-4xl font-semibold">{context.time}</p>
              <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="opacity-80">{t('court')}</dt>
                <dd className="m-0">{context.court}</dd>
                <dt className="opacity-80">{t('date')}</dt>
                <dd className="m-0">{context.date}</dd>
                <dt className="opacity-80">{t('total')}</dt>
                <dd className="m-0">{context.price}</dd>
              </dl>
              <p className="mb-0 mt-4 text-sm">{t('holdNote')}</p>
            </>
          ) : (
            <>
              <h1 className="m-0 font-display text-3xl font-semibold">{t('plainTitle')}</h1>
              <p className="mb-0 mt-2 text-sm">{t('plainBody')}</p>
            </>
          )}
        </div>
      </section>
      <div className="p-6">
        <Tabs
          aria-label={t('tabs')}
          selectedKey={mode}
          onSelectionChange={select}
          items={[
            { key: 'login', label: t('signIn'), content: form('login') },
            { key: 'register', label: t('signUp'), content: form('register') },
          ]}
        />
      </div>
    </div>
  );
}
