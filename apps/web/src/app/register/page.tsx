import { redirect } from 'next/navigation';
import { withParams } from '../../lib/cursors';

/** The old address of the "Create account" tab. */
export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  redirect(withParams('/login', { mode: 'register', next }));
}
