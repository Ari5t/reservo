import { unwrap } from '@reservo/web-session/server';
import { getTranslations } from 'next-intl/server';
import { ConfirmAction } from '../../../components/confirm-action';
import { NewStaffForm } from '../../../components/new-staff-form';
import { Badge } from '../../../components/solune';
import { formatDay } from '../../../lib/format';
import { manageableRoles } from '../../../lib/permissions';
import { deactivateStaffAction } from '../../../server/account-actions';
import { listStaff } from '../../../server/data';
import { currentRole } from '../../../server/gateway';

export async function generateMetadata() {
  return { title: (await getTranslations('staff'))('title') };
}

export default async function StaffPage() {
  const t = await getTranslations('staff');
  const { items } = unwrap(await listStaff(), '/staff');
  const roles = manageableRoles(await currentRole());

  return (
    <>
      <h1 className="mb-4 mt-0 font-display text-4xl font-semibold">{t('title')}</h1>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <caption className="mb-2 text-left text-muted">{t('caption')}</caption>
          <thead>
            <tr className="border-b border-border text-sm text-muted">
              {(['email', 'role', 'createdOn', 'status', 'action'] as const).map((key) => (
                <th key={key} scope="col" className="px-3 py-2">
                  {t(key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((account) => (
              <tr key={account.id} className="border-b border-border">
                <td className="px-3 py-2">{account.email}</td>
                <td className="px-3 py-2">{t(`roles.${account.role}`)}</td>
                <td className="px-3 py-2">{formatDay(account.createdAt)}</td>
                <td className="px-3 py-2">
                  {account.deactivatedAt && <Badge tone="neutral">{t('deactivated')}</Badge>}
                </td>
                <td className="px-3 py-2">
                  {!account.deactivatedAt && (roles as string[]).includes(account.role) && (
                    <ConfirmAction
                      action={deactivateStaffAction}
                      id={account.id}
                      label={t('deactivate')}
                      title={t('deactivateTitle', { email: account.email })}
                      body={t('deactivateBody')}
                      confirm={t('deactivateConfirm')}
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="mb-3 mt-8 text-[1.0625rem] font-medium">{t('newTitle')}</h2>
      <NewStaffForm roles={roles} />
    </>
  );
}
