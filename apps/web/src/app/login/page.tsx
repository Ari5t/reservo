import { getTranslations } from 'next-intl/server';
import { AuthForm } from '../../components/auth-form';
import { safeNext } from '../../lib/next-path';
import { loginAction } from '../../server/auth-actions';

export async function generateMetadata() {
  return { title: (await getTranslations('auth'))('signIn') };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const t = await getTranslations('auth');
  const { next } = await searchParams;
  return (
    <>
      <h1 className="mb-4 mt-0 font-display text-4xl font-semibold">{t('signIn')}</h1>
      <AuthForm mode="login" action={loginAction} next={safeNext(next)} />
    </>
  );
}
