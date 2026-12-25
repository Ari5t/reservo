import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { WidgetDoorway } from '../../components/widget-doorway';
import { withParams } from '../../lib/cursors';
import { embedOrigins } from '../../server/embed-origins';

type Query = Partial<
  Record<'venue' | 'service' | 'court' | 'date' | 'slot' | 'origin', string | string[]>
>;

/**
 * Where a widget's popup lands. Any site can link here and `Lax` cookies come along, so it must
 * never hold a slot by itself: it only leads to sign-in or the venue page.
 */
export default async function BookPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const text = (key: keyof Query) =>
    typeof query[key] === 'string' ? (query[key] as string) : undefined;
  const venueId = z.guid().safeParse(query.venue).data;
  if (!venueId) notFound();

  const [service, court, date, slot, origin] = (
    ['service', 'court', 'date', 'slot', 'origin'] as const
  ).map(text);
  const venuePath = `/venues/${venueId}`;
  const to =
    service && court && date && slot
      ? withParams('/login', { next: withParams(venuePath, { service, court, date, slot }) })
      : venuePath;
  const listed = origin && (await embedOrigins(venueId, await headers()))?.includes(origin);

  return <WidgetDoorway to={to} note={listed ? { venueId, origin } : undefined} />;
}
