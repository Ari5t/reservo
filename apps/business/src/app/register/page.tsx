import { getTranslations } from 'next-intl/server';
import { AuthForm } from '../../components/auth-form';
import { signInNext } from '../../server/signed-in';

export async function generateMetadata() {
  return { title: (await getTranslations('auth'))('signUp') };
}

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return <AuthForm mode="register" next={await signInNext((await searchParams).next)} />;
}
