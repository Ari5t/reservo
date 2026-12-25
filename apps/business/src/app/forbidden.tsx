import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { PageHeader } from '../components/page-header';
import { PlainPage } from '../components/plain-page';
import { Button, Link } from '../components/solune';
import { getConfig } from '../config';
import { signOutAction } from '../server/auth-actions';

export default async function Forbidden() {
  // Next renders this page into static ones too: `WEB_URL` is known only at run time.
  await connection();
  const t = await getTranslations('forbidden');
  return (
    <PlainPage>
      <PageHeader title={t('title')} />
      <p className="mt-0">{t('body')}</p>
      <div className="flex items-center gap-4">
        <Link href={getConfig().webUrl}>{t('site')}</Link>
        <form action={signOutAction}>
          <Button type="submit" variant="secondary">
            {t('signOut')}
          </Button>
        </form>
      </div>
    </PlainPage>
  );
}
