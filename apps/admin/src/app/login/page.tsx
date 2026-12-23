import { safeNext } from '@reservo/web-session';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { LoginForm } from '../../components/login-form';
import { callGateway } from '../../server/gateway';
import { ACCESS_COOKIE } from '../../server/session';

export async function generateMetadata() {
  return { title: (await getTranslations('auth'))('signIn') };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const t = await getTranslations('auth');
  const next = safeNext((await searchParams).next);
  // Already signed in: go where signing in would have gone. The gateway confirms the token first,
  // so a revoked or forged cookie shows the form instead of bouncing back to a page that sent it here.
  if (
    (await cookies()).has(ACCESS_COOKIE) &&
    (await callGateway((api) => api.GET('/auth/me'))).kind === 'ok'
  ) {
    redirect(next === '/' ? '/venues' : next);
  }
  return (
    <div className="mx-auto max-w-sm">
      <h1 className="mb-4 mt-0 font-display text-4xl font-semibold">{t('title')}</h1>
      <LoginForm next={next} />
    </div>
  );
}
