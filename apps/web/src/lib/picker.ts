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
