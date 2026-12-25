import { unwrap } from '@reservo/web-session/server';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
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
  const heading = 'mb-3 mt-0 text-[1.0625rem] font-medium';

  return (
    <>
      <section className="mb-6">
        <h2 className={heading}>{t('websites')}</h2>
        <WebsitesForm venueId={venue.id} origins={origins} />
      </section>
      <section>
        <h2 className={heading}>{t('builder')}</h2>
        {venue.status !== 'active' && <p className="mt-0">{t('inReview')}</p>}
        <WidgetBuilder venueId={venue.id} webOrigin={new URL(getConfig().webUrl).origin} />
      </section>
    </>
  );
}
