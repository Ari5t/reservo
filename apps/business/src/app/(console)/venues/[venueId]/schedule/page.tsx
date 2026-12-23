import { getTranslations } from 'next-intl/server';
import { ExceptionForm } from '../../../../../components/exception-form';
import { HoursForm } from '../../../../../components/hours-form';
import { RemoveButton } from '../../../../../components/remove-button';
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
  const heading = 'mb-3 mt-0 text-[1.0625rem] font-medium';

  return (
    <>
      <section className="mb-8">
        <h2 className={heading}>{t('title')}</h2>
        <p className="mb-4 mt-0 text-muted">{t('timeZone', { zone: venue.timeZone })}</p>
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
        <h2 id="exceptions" tabIndex={-1} className={heading}>
          {exceptions('title')}
        </h2>
        {upcoming.length === 0 ? (
          <p>{exceptions('empty')}</p>
        ) : (
          <ul className="m-0 mb-4 flex list-none flex-col gap-3 p-0">
            {upcoming.map((exception) => {
              const date = formatDate(`${exception.date}T00:00:00Z`, 'UTC');
              const target = exception.resourceId
                ? (courts.get(exception.resourceId) ?? exception.resourceId)
                : exceptions('wholeVenue');
              return (
                <li key={exception.id} className="flex flex-wrap items-center gap-3">
                  <span>
                    {date} · {target} ·{' '}
                    {exception.closed
                      ? exceptions('closed')
                      : exception.intervals.map(span).join(', ')}
                  </span>
                  {!archived && (
                    <RemoveButton
                      action={removeExceptionAction.bind(null, venue.id, exception.id)}
                      label={exceptions('removeLabel', { date, target })}
                      focusId="exceptions"
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {!archived && (
          <>
            <h3 className="mb-3 mt-4 text-base font-medium">{exceptions('newTitle')}</h3>
            <ExceptionForm
              venueId={venue.id}
              courts={venue.resources
                .filter((r) => !r.archivedAt)
                .map(({ id, name }) => ({ id, name }))}
            />
          </>
        )}
      </section>
    </>
  );
}
