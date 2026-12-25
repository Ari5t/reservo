import { unwrap } from '@reservo/web-session/server';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { SectionHeader } from '../../../../../components/page-header';
import { Alert } from '../../../../../components/solune';
import { WebsitesForm } from '../../../../../components/websites-form';
import { WidgetBuilder } from '../../../../../components/widget-builder';
import { getConfig } from '../../../../../config';
import { getEmbedOrigins, venueOf } from '../../../../../server/data';

export default async function WidgetPage({ params }: { params: Promise<{ venueId: string }> }) {
  const { venueId } = await params;
  const path = `/venues/${venueId}/widget`;
  const venue = await venueOf(venueId, path);
  if (venue.archivedAt) notFound();
  const { origins } = unwrap(await getEmbedOrigins(venue.id), path);
  const t = await getTranslations('widget');

  return (
    <>
      <section className="mb-8">
        <SectionHeader title={t('websites')} />
        <WebsitesForm venueId={venue.id} origins={origins} />
      </section>
      <section>
        <SectionHeader title={t('builder')} />
        {venue.status !== 'active' && (
          <div className="mb-4">
            <Alert>{t('inReview')}</Alert>
          </div>
        )}
        <WidgetBuilder venueId={venue.id} webOrigin={new URL(getConfig().webUrl).origin} />
      </section>
    </>
  );
}
