import { getTranslations } from 'next-intl/server';
import { AuthForm } from '../../components/auth-form';
import { signInNext } from '../../server/signed-in';

export async function generateMetadata() {
  return { title: (await getTranslations('auth'))('signIn') };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return <AuthForm mode="login" next={await signInNext((await searchParams).next)} />;
}
