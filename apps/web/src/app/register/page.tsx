import { getTranslations } from 'next-intl/server';
import { AuthForm } from '../../components/auth-form';
import { registerAction } from '../../server/auth-actions';

export async function generateMetadata() {
  return { title: (await getTranslations('auth'))('signUp') };
}

export default async function RegisterPage() {
  const t = await getTranslations('auth');
  return (
    <>
      <h1 className="mb-4 mt-0 font-display text-4xl font-semibold">{t('signUp')}</h1>
      <AuthForm mode="register" action={registerAction} />
    </>
  );
}
