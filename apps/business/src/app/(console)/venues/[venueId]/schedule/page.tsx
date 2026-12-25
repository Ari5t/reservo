import { getTranslations } from 'next-intl/server';
import { AddException } from '../../../../../components/exception-form';
import { HoursForm } from '../../../../../components/hours-form';
import { SectionHeader } from '../../../../../components/page-header';
import { RemoveButton } from '../../../../../components/remove-button';
import { EmptyState, Table } from '../../../../../components/solune';
import { resolveFromDate } from '../../../../../lib/dates';
import { formatDate, weekdayName } from '../../../../../lib/format';
import { toWeek } from '../../../../../lib/hours';
import { venueOf } from '../../../../../server/data';
import { removeExceptionAction } from '../../../../../server/schedule-actions';

export default async function SchedulePage({ params }: { params: Promise<{ venueId: string }> }) {
  const { venueId } = await params;
  const venue = await venueOf(venueId, `/venues/${venueId}/schedule`);
  const t = await getTranslations('hours');
  const exceptions = await getTranslations('exceptions');
  const archived = Boolean(venue.archivedAt);
  const courts = new Map(venue.resources.map((r) => [r.id, r.name]));
  // Dates are the venue's, so "today" is too.
  const today = resolveFromDate(undefined, venue.timeZone);
  const upcoming = venue.exceptions.filter((e) => e.date >= today);
  const span = (i: { start: string; end: string }) => `${i.start}–${i.end}`;
  const rows = upcoming.map((exception) => {
    const date = formatDate(`${exception.date}T00:00:00Z`, 'UTC');
    const target = exception.resourceId
      ? (courts.get(exception.resourceId) ?? exception.resourceId)
      : exceptions('wholeVenue');
    return {
      key: exception.id,
      cells: {
        date: <span className="whitespace-nowrap">{date}</span>,
        target,
        hours: exception.closed ? exceptions('closed') : exception.intervals.map(span).join(', '),
        actions: !archived && (
          <RemoveButton
            action={removeExceptionAction.bind(null, venue.id, exception.id)}
            label={exceptions('removeLabel', { date, target })}
            focusId="exceptions"
          />
        ),
      },
    };
  });

  return (
    <>
      <section className="mb-8">
        <SectionHeader title={t('title')} />
        <p className="mb-1 mt-0 text-sm text-muted">{t('timeZone', { zone: venue.timeZone })}</p>
        {archived ? (
          <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
            {[1, 2, 3, 4, 5, 6, 7].map((day) => (
              <div key={day} className="contents">
                <dt className="text-muted">{weekdayName(day, 'long')}</dt>
                <dd className="m-0">
                  {venue.openingHours
                    .filter((h) => h.weekday === day)
                    .map(span)
                    .join(', ') || t('closed')}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <HoursForm venueId={venue.id} initial={toWeek(venue.openingHours)} />
        )}
      </section>

      <section>
        <SectionHeader
          id="exceptions"
          title={exceptions('title')}
          action={
            !archived && (
              <AddException
                venueId={venue.id}
                courts={venue.resources
                  .filter((r) => !r.archivedAt)
                  .map(({ id, name }) => ({ id, name }))}
              />
            )
          }
        />
        <Table
          caption={exceptions('title')}
          isCaptionHidden
          columns={[
            { key: 'date', header: exceptions('date'), isRowHeader: true },
            { key: 'target', header: exceptions('target') },
            { key: 'hours', header: exceptions('hours') },
            { key: 'actions', header: exceptions('actions'), isHeaderHidden: true, align: 'end' },
          ]}
          rows={rows}
          empty={<EmptyState title={exceptions('empty')} />}
        />
      </section>
    </>
  );
}
