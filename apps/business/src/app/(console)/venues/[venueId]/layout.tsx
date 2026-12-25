import type { ReactNode } from 'react';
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
      <h1 className="mb-2 mt-0 font-display text-4xl font-semibold">{venue.name}</h1>
      <p className="mb-3 mt-0 flex flex-wrap items-center gap-3">
        <VenueStatusBadge status={venue.status} archived={Boolean(venue.archivedAt)} />
        <span className="text-muted">
          {venue.category} · {venue.timeZone} · {venue.currency}
        </span>
      </p>
      <VenueNav venueId={venue.id} archived={Boolean(venue.archivedAt)} />
      {children}
    </>
  );
}
