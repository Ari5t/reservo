import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { getTranslations } from 'next-intl/server';
import { AuthPanel } from '../../components/auth-panel';
import { homeFor, parseBookingNext, safeNext } from '../../lib/next-path';
import { bookingContext } from '../../server/booking-context';
import { currentRole } from '../../server/role';
import { ACCESS_COOKIE } from '../../server/session';

export async function generateMetadata() {
  return { title: (await getTranslations('auth'))('signIn') };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; mode?: string }>;
}) {
  const query = await searchParams;
  const next = safeNext(query.next);
  // Already signed in: go where signing in would have gone.
  if ((await cookies()).has(ACCESS_COOKIE)) {
    redirect(next === '/' ? homeFor(await currentRole()) : next);
  }
  const choice = parseBookingNext(next);
  const context = choice && (await bookingContext(choice));
  return (
    <AuthPanel
      initialMode={query.mode === 'register' ? 'register' : 'login'}
      next={next}
      idempotencyKey={crypto.randomUUID()}
      {...(context && { context })}
    />
  );
}
