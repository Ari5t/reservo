import { accountRoles } from '@reservo/contracts';
import { unwrap } from '@reservo/web-session/server';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ConfirmAction } from '../../../components/confirm-action';
import { Badge, Button, TextField } from '../../../components/solune';
import { formatDay } from '../../../lib/format';
import { blockUserAction, unblockUserAction } from '../../../server/account-actions';
import { listUsers } from '../../../server/data';

export async function generateMetadata() {
  return { title: (await getTranslations('users'))('title') };
}

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; role?: string; id?: string; cursor?: string }>;
}) {
  const t = await getTranslations('users');
  const query = await searchParams;
  const one = (value: unknown) => (typeof value === 'string' && value ? value : undefined);
  const email = one(query.email);
  const role = accountRoles.find((r) => r === query.role);
  const id = one(query.id);
  const cursor = one(query.cursor);

  const filters = new URLSearchParams(
    Object.entries({ email, role, id }).flatMap(([key, value]) => (value ? [[key, value]] : [])),
  );
  const hrefOf = (next?: string) => {
    const params = new URLSearchParams(filters);
    if (next) params.set('cursor', next);
    return params.size ? `/users?${params}` : '/users';
  };
  const { items, nextCursor } = unwrap(
    await listUsers({ email, role, id, cursor }),
    hrefOf(cursor),
  );

  return (
    <>
      <h1 className="mb-4 mt-0 font-display text-4xl font-semibold">{t('title')}</h1>
      {/* A plain GET form: the filters live in the URL and work before the scripts load. */}
      <form role="search" action="/users" className="mb-4 flex flex-wrap items-end gap-4">
        <TextField
          key={email ?? ''}
          label={t('emailFilter')}
          name="email"
          defaultValue={email ?? ''}
        />
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted">{t('role')}</span>
          <select
            key={role ?? ''}
            name="role"
            defaultValue={role ?? ''}
            className="rounded-md border border-border-strong bg-surface px-3 py-2 text-text"
          >
            <option value="">{t('anyRole')}</option>
            {accountRoles.map((r) => (
              <option key={r} value={r}>
                {t(`roles.${r}`)}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit">{t('search')}</Button>
      </form>
      {id && (
        <p>
          <Link href="/users">{t('showAll')}</Link>
        </p>
      )}
      {items.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <caption className="mb-2 text-left text-muted">{t('caption')}</caption>
            <thead>
              <tr className="border-b border-border text-sm text-muted">
                {(['email', 'role', 'created', 'status', 'action'] as const).map((key) => (
                  <th key={key} scope="col" className="px-3 py-2">
                    {t(key)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((user) => {
                const kind = user.blockedAt ? 'unblock' : 'block';
                return (
                  <tr key={user.id} className="border-b border-border">
                    <td className="px-3 py-2">{user.email}</td>
                    <td className="px-3 py-2">{t(`roles.${user.role}`)}</td>
                    <td className="px-3 py-2">{formatDay(user.createdAt)}</td>
                    <td className="px-3 py-2">
                      {user.blockedAt && <Badge tone="danger">{t('blocked')}</Badge>}
                    </td>
                    <td className="px-3 py-2">
                      <ConfirmAction
                        // A new key closes the dialog once the account has changed.
                        key={kind}
                        action={user.blockedAt ? unblockUserAction : blockUserAction}
                        id={user.id}
                        label={t(kind)}
                        title={t(`${kind}Title`, { email: user.email })}
                        body={t(`${kind}Body`)}
                        confirm={t(`${kind}Confirm`)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-6 flex gap-4">
        {cursor && <Link href={hrefOf()}>{t('first')}</Link>}
        {nextCursor && <Link href={hrefOf(nextCursor)}>{t('next')}</Link>}
      </p>
    </>
  );
}
