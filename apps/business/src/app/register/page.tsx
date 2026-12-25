import { getTranslations } from 'next-intl/server';
import { AuthForm } from '../../components/auth-form';
import { PlainPage } from '../../components/plain-page';
import { signInNext } from '../../server/signed-in';

export async function generateMetadata() {
  return { title: (await getTranslations('auth'))('signUp') };
}

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = await signInNext((await searchParams).next);
  return (
    <PlainPage>
      <AuthForm mode="register" next={next} />
    </PlainPage>
  );
}
