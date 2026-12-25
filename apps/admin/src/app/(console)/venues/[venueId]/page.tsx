import { OWNER_BLOCKED } from '@reservo/contracts';
import { unwrap } from '@reservo/web-session/server';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { z } from 'zod';
import { Badge } from '../../../../components/solune';
import { VenueDecisions } from '../../../../components/venue-decisions';
import { VenueStatusBadge } from '../../../../components/venue-status-badge';
import { formatMoney, weekdayName } from '../../../../lib/format';
import { manageableRoles, managesBookings, venueDecisions } from '../../../../lib/permissions';
import { getVenue } from '../../../../server/data';
import { currentRole } from '../../../../server/gateway';

type Props = { params: Promise<{ venueId: string }> };

async function venueOf({ params }: Props) {
  const { venueId } = await params;
  if (!z.guid().safeParse(venueId).success) notFound();
  return unwrap(await getVenue(venueId), `/venues/${venueId}`);
}

export async function generateMetadata(props: Props) {
  return { title: (await venueOf(props)).name };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 mt-0 text-[1.0625rem] font-medium">{title}</h2>
      {children}
    </section>
  );
}

export default async function VenuePage(props: Props) {
  const venue = await venueOf(props);
  const role = await currentRole();
  const t = await getTranslations('venue');
  const courts = new Map(venue.resources.map((court) => [court.id, court.name]));
  const archived = (at: string | null) => at && <Badge tone="neutral">{t('archived')}</Badge>;
  const list = 'm-0 flex list-none flex-col gap-2 p-0';
  const attributes = Object.entries(venue.attributes);

  return (
    <>
      <h1 className="mb-2 mt-0 font-display text-4xl font-semibold">{venue.name}</h1>
      <p className="mt-0 flex flex-wrap items-center gap-3">
        <VenueStatusBadge status={venue.status} />
        {archived(venue.archivedAt)}
        <span className="text-muted">
          {venue.category} · {venue.timeZone} · {venue.currency}
        </span>
      </p>
      {venue.statusReason && (
        <p className="mt-3">
          {t('reason')}{' '}
          {venue.statusReason === OWNER_BLOCKED ? t('ownerBlocked') : venue.statusReason}
        </p>
      )}
      {manageableRoles(role).length > 0 && (
        <p className="my-3">
          <Link href={`/users?id=${venue.ownerId}`}>{t('owner')}</Link>
        </p>
      )}
      {managesBookings(role) && (
        <p className="my-3">
          <Link href={`/venues/${venue.id}/bookings`}>{t('bookings')}</Link>
        </p>
      )}
      <VenueDecisions venueId={venue.id} decisions={venueDecisions(role, venue.status)} />

      {attributes.length > 0 && (
        <Section title={t('attributes')}>
          <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
            {attributes.map(([key, value]) => (
              <div key={key} className="contents">
                <dt className="text-muted">{key}</dt>
                <dd className="m-0">{typeof value === 'string' ? value : JSON.stringify(value)}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}
      <Section title={t('courts')}>
        <ul className={list}>
          {venue.resources.map((court) => (
            <li key={court.id}>
              {court.name} {archived(court.archivedAt)}
              {Object.keys(court.attributes).length > 0 && (
                <span className="block text-sm text-muted">{JSON.stringify(court.attributes)}</span>
              )}
            </li>
          ))}
        </ul>
      </Section>
      <Section title={t('services')}>
        <ul className={list}>
          {venue.services.map((service) => (
            <li key={service.id}>
              <span className="font-medium">{service.name}</span> {archived(service.archivedAt)}
              <span className="block">
                {t('service', {
                  minutes: service.durationMinutes,
                  price: formatMoney(service.basePrice, venue.currency),
                  courts: service.resourceIds.map((id) => courts.get(id) ?? id).join(', '),
                })}
              </span>
              {service.pricingRules.map((rule) => (
                <span key={rule.id} className="block text-sm text-muted">
                  {t('rule', {
                    days: rule.weekdays.map(weekdayName).join(', '),
                    start: rule.start,
                    end: rule.end,
                    price: formatMoney(rule.price, venue.currency),
                  })}
                </span>
              ))}
            </li>
          ))}
        </ul>
      </Section>
      <Section title={t('hours')}>
        <ul className={list}>
          {venue.openingHours.map((hours) => (
            <li key={`${hours.weekday}-${hours.start}`}>
              {weekdayName(hours.weekday)} {hours.start}–{hours.end}
            </li>
          ))}
        </ul>
      </Section>
      {venue.exceptions.length > 0 && (
        <Section title={t('exceptions')}>
          <ul className={list}>
            {venue.exceptions.map((exception) => (
              <li key={exception.id}>
                {exception.date},{' '}
                {exception.resourceId
                  ? (courts.get(exception.resourceId) ?? exception.resourceId)
                  : t('allCourts')}
                :{' '}
                {exception.closed
                  ? t('closed')
                  : exception.intervals.map((i) => `${i.start}–${i.end}`).join(', ')}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
