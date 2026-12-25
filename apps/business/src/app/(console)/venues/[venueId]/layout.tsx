import type { ReactNode } from 'react';
import { CategoryName } from '../../../../components/category-name';
import { PageHeader } from '../../../../components/page-header';
import { VenueNav } from '../../../../components/venue-nav';
import { VenueStatusBadge } from '../../../../components/venue-status-badge';
import { venueOf } from '../../../../server/data';

type Props = { params: Promise<{ venueId: string }> };

export async function generateMetadata({ params }: Props) {
  return { title: (await venueOf((await params).venueId)).name };
}

export default async function VenueLayout({ params, children }: Props & { children: ReactNode }) {
  const venue = await venueOf((await params).venueId);
  return (
    <>
      <PageHeader
        title={venue.name}
        meta={
          <>
            <VenueStatusBadge status={venue.status} archived={Boolean(venue.archivedAt)} />
            <span>
              <CategoryName category={venue.category} /> · {venue.timeZone} · {venue.currency}
            </span>
          </>
        }
      />
      <VenueNav venueId={venue.id} archived={Boolean(venue.archivedAt)} />
      {children}
    </>
  );
}
