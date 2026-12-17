export interface PickerService {
  id: string;
  resourceIds: string[];
}

export interface Choice {
  serviceId: string;
  resourceId: string;
}

/**
 * The requested service and court when valid, otherwise the first service and its first court.
 * Returns undefined when nothing can be booked.
 */
export function resolveChoice(
  services: PickerService[],
  activeResourceIds: Set<string>,
  requested: { service?: string | undefined; court?: string | undefined },
): Choice | undefined {
  const service = services.find((s) => s.id === requested.service) ?? services[0];
  if (!service) return undefined;
  const courts = service.resourceIds.filter((id) => activeResourceIds.has(id));
  const resourceId = courts.find((id) => id === requested.court) ?? courts[0];
  return resourceId ? { serviceId: service.id, resourceId } : undefined;
}

export type PartOfDay = 'morning' | 'afternoon' | 'evening';

/** Morning before 12:00, afternoon 12:00 to 17:59, evening from 18:00, by the venue's wall clock. */
export function partOfDay(iso: string, timeZone: string): PartOfDay {
  const hour = Number(
    new Intl.DateTimeFormat('en', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(
      new Date(iso),
    ),
  );
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
}

const ORDER: PartOfDay[] = ['morning', 'afternoon', 'evening'];

/** Groups slots by part of the day in time order; empty parts are left out. */
export function groupByPartOfDay<T extends { start: string }>(
  slots: T[],
  timeZone: string,
): { part: PartOfDay; slots: T[] }[] {
  return ORDER.map((part) => ({
    part,
    slots: slots.filter((s) => partOfDay(s.start, timeZone) === part),
  })).filter((g) => g.slots.length > 0);
}

/** A slot priced above the service's base price is a peak slot. */
export const isPeak = (price: number, basePrice: number): boolean => price > basePrice;
