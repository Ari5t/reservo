export type Missing = 'courts' | 'services' | 'hours';

interface Setup {
  resources: { id: string; archivedAt: string | null }[];
  services: { resourceIds: string[]; archivedAt: string | null }[];
  openingHours: unknown[];
}

/** What a venue still needs before clients can book it, in the order to add it. */
export function missingItems({ resources, services, openingHours }: Setup): Missing[] {
  const courts = new Set(resources.filter((r) => !r.archivedAt).map((r) => r.id));
  const bookable = services.some(
    (s) => !s.archivedAt && s.resourceIds.some((id) => courts.has(id)),
  );
  return [
    ...(courts.size ? [] : ['courts' as const]),
    ...(bookable ? [] : ['services' as const]),
    ...(openingHours.length ? [] : ['hours' as const]),
  ];
}
