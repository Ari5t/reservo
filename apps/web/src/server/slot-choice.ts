import { getTranslations } from 'next-intl/server';
import { unwrap } from '@reservo/web-session/server';
import type { SlotChoiceProps } from '../components/slot-choice';
import { dateWindow, resolveDate } from '../lib/dates';
import { formatDate, formatMoney, formatTime } from '../lib/format';
import { groupByPartOfDay, isPeak, resolveChoice } from '../lib/picker';
import { getAvailability, type Venue } from './data';

export interface SlotQuery {
  service?: string | undefined;
  court?: string | undefined;
  date?: string | undefined;
  slot?: string | undefined;
}

/**
 * What the slot choice of a venue needs, with the free slots of the chosen court and day; undefined
 * when the venue has nothing to book. `path` is where sign-in returns to if the read needs one.
 */
export async function slotChoice(
  venue: Venue,
  query: SlotQuery,
  path: string,
): Promise<SlotChoiceProps | undefined> {
  const services = venue.services.filter((s) => !s.archivedAt);
  const courts = venue.resources.filter((r) => !r.archivedAt);
  const choice = resolveChoice(services, new Set(courts.map((c) => c.id)), {
    service: query.service,
    court: query.court,
  });
  if (!choice) return undefined;

  const window = dateWindow(venue.timeZone);
  const date = resolveDate(query.date, window);
  const availability = unwrap(await getAvailability(venue.id, { ...choice, date }), path);
  const service = services.find((s) => s.id === choice.serviceId);
  const [t, tp] = await Promise.all([getTranslations('venue'), getTranslations('picker')]);
  const groups = groupByPartOfDay(availability.slots, venue.timeZone).map(({ part, slots }) => {
    const items = slots.map((s) => ({
      key: s.start,
      label: formatTime(s.start, venue.timeZone),
      secondary: formatMoney(s.price, availability.currency),
      isPeak: service ? isPeak(s.price, service.basePrice) : false,
    }));
    return {
      key: part,
      label: tp(part),
      ...(items.some((i) => i.isPeak) && { badge: tp('peak') }),
      slots: items,
    };
  });
  const chosen = availability.slots.find((s) => s.start === query.slot);
  const courtsOfService = courts.filter((c) => service?.resourceIds.includes(c.id));
  return {
    services: services.map((s) => ({
      key: s.id,
      label: t('serviceChip', {
        name: s.name,
        minutes: s.durationMinutes,
        price: formatMoney(s.basePrice, venue.currency),
      }),
    })),
    courts: courtsOfService.map((c) => ({ key: c.id, label: c.name })),
    serviceId: choice.serviceId,
    resourceId: choice.resourceId,
    date,
    minDate: window.min,
    maxDate: window.max,
    groups,
    ...(chosen && {
      selectedSlot: chosen.start,
      summary: {
        court: courtsOfService.find((c) => c.id === choice.resourceId)?.name ?? '',
        date: formatDate(chosen.start, venue.timeZone),
        time: `${formatTime(chosen.start, venue.timeZone)}–${formatTime(chosen.end, venue.timeZone)}`,
        total: formatMoney(chosen.price, availability.currency),
      },
    }),
    timeZone: venue.timeZone,
  };
}
