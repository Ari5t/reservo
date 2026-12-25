import { CalendarDateTime, toZoned } from '@internationalized/date';
import type { paths } from '@reservo/api-client';

// Typed by the gateway's OpenAPI document: a contract change breaks the type check here.
type Body<P extends keyof paths, M extends keyof paths[P], S extends number> = paths[P][M] extends {
  responses: Record<S, { content: { 'application/json': infer B } }>;
}
  ? B
  : never;

export type Venue = Body<'/venues/{venueId}', 'get', 200>;
export type Booking = Body<'/bookings/{id}', 'get', 200>;
export type Slot = Body<'/venues/{venueId}/availability', 'get', 200>['slots'][number];
export type Payment = Body<'/payments', 'get', 200>;
export type Tokens = Body<'/auth/login', 'post', 200>;

export const LISBON = 'Europe/Lisbon';

export const ids = {
  lisbonPadel: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  portoTennis: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  faroPadel: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  padelService: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  tennisService: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  court1: '11111111-1111-4111-8111-111111111111',
  court2: '22222222-2222-4222-8222-222222222222',
  tennisCourt: '33333333-3333-4333-8333-333333333333',
  faroService: '44444444-4444-4444-8444-444444444444',
  faroCourt: '55555555-5555-4555-8555-555555555555',
} as const;

function venue(
  id: string,
  name: string,
  category: string,
  service: { id: string; name: string },
  courts: { id: string; name: string }[],
  city?: string,
): Venue {
  return {
    id,
    name,
    category,
    timeZone: LISBON,
    currency: 'EUR',
    attributes: city ? { city } : {},
    revision: 1,
    status: 'active',
    statusReason: null,
    archivedAt: null,
    resources: courts.map((c) => ({ ...c, attributes: {}, archivedAt: null })),
    services: [
      {
        ...service,
        durationMinutes: 60,
        stepMinutes: 30,
        capacity: 4,
        basePrice: 2400,
        resourceIds: courts.map((c) => c.id),
        pricingRules: [],
        archivedAt: null,
      },
    ],
    openingHours: [],
    exceptions: [],
  };
}

export const defaultVenues = (): Venue[] => [
  venue(
    ids.lisbonPadel,
    'Lisbon Padel Club',
    'padel',
    { id: ids.padelService, name: 'Padel 60 min' },
    [
      { id: ids.court1, name: 'Court 1' },
      { id: ids.court2, name: 'Court 2' },
    ],
    'Lisbon',
  ),
  venue(
    ids.portoTennis,
    'Porto Tennis Center',
    'tennis',
    { id: ids.tennisService, name: 'Tennis 60 min' },
    [{ id: ids.tennisCourt, name: 'Clay court' }],
  ),
  venue(ids.faroPadel, 'Faro Padel Arena', 'padel', { id: ids.faroService, name: 'Padel 90 min' }, [
    { id: ids.faroCourt, name: 'Court A' },
  ]),
];

/** The instant a wall-clock time falls on in Lisbon on a local date, whatever the season. */
export function lisbonInstant(date: string, hour: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return toZoned(new CalendarDateTime(y, m, d, hour), LISBON).toAbsoluteString();
}

export function bookingFixture(over: Partial<Booking> & Pick<Booking, 'id'>): Booking {
  const startsAt = over.startsAt ?? '2027-01-15T18:00:00.000Z';
  return {
    venueId: ids.lisbonPadel,
    serviceId: ids.padelService,
    resourceId: ids.court1,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + 3_600_000).toISOString(),
    status: 'confirmed',
    holdExpiresAt: null,
    price: 2400,
    currency: 'EUR',
    createdAt: '2026-12-01T10:00:00.000Z',
    cancelledBy: null,
    cancelReason: null,
    ...over,
  };
}
