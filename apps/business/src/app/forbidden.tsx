import { getTranslations } from 'next-intl/server';
import { PageHeader } from '../components/page-header';
import { PlainPage } from '../components/plain-page';
import { Button, Link } from '../components/solune';
import { getConfig } from '../config';
import { signOutAction } from '../server/auth-actions';

export default async function Forbidden() {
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
