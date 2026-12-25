import type { paths } from '@reservo/api-client';

// Typed by the gateway's OpenAPI document: a contract change breaks the type check here.
type Body<P extends keyof paths, M extends keyof paths[P], S extends number> = paths[P][M] extends {
  responses: Record<S, { content: { 'application/json': infer B } }>;
}
  ? B
  : never;

export type Venue = Body<'/owner/venues/{venueId}', 'get', 200>;
export type Booking = Body<'/owner/venues/{venueId}/bookings', 'get', 200>['items'][number];
export type Tokens = Body<'/auth/login', 'post', 200>;
export type StubVenue = Venue & { ownerId: string; embedOrigins?: string[] };

export interface Account {
  id: string;
  email: string;
  role: 'owner' | 'client';
  password: string;
}

export const PASSWORD = 'correct-password-1';

export const ids = {
  owner: '00000000-0000-4000-8000-000000000001',
  client: '00000000-0000-4000-8000-000000000002',
  newOwner: '00000000-0000-4000-8000-000000000003',
  lisbon: 'aaaaaaaa-0000-4000-8000-000000000001',
  porto: 'aaaaaaaa-0000-4000-8000-000000000002',
  archived: 'aaaaaaaa-0000-4000-8000-000000000003',
  unknown: 'aaaaaaaa-0000-4000-8000-00000000ffff',
  court1: 'cccccccc-0000-4000-8000-000000000001',
  court2: 'cccccccc-0000-4000-8000-000000000002',
  oldCourt: 'cccccccc-0000-4000-8000-000000000003',
  padel: 'dddddddd-0000-4000-8000-000000000001',
  rule: 'eeeeeeee-0000-4000-8000-000000000001',
} as const;

export const defaultAccounts = (): Account[] => [
  { id: ids.owner, email: 'owner@reservo.local', role: 'owner', password: PASSWORD },
  { id: ids.client, email: 'client@reservo.local', role: 'client', password: PASSWORD },
  { id: ids.newOwner, email: 'fresh@reservo.local', role: 'owner', password: PASSWORD },
];

export function venue(id: string, name: string, over: Partial<StubVenue> = {}): StubVenue {
  return {
    id,
    ownerId: ids.owner,
    name,
    category: 'padel',
    timeZone: 'Europe/Lisbon',
    currency: 'EUR',
    attributes: {},
    revision: 1,
    status: 'active',
    statusReason: null,
    archivedAt: null,
    resources: [],
    services: [],
    openingHours: [],
    exceptions: [],
    ...over,
  };
}

/** A complete venue: two courts (and an archived one), a service with a peak price, hours. */
export const lisbon = (over: Partial<StubVenue> = {}): StubVenue =>
  venue(ids.lisbon, 'Lisbon Padel Club', {
    attributes: { city: 'Lisbon', parking: true },
    resources: [
      {
        id: ids.court1,
        name: 'Court 1',
        attributes: { surface: 'turf', indoor: false, lighting: 'led' },
        archivedAt: null,
      },
      { id: ids.court2, name: 'Court 2', attributes: {}, archivedAt: null },
      {
        id: ids.oldCourt,
        name: 'Old court',
        attributes: {},
        archivedAt: '2026-11-01T10:00:00.000Z',
      },
    ],
    services: [
      {
        id: ids.padel,
        name: 'Padel 60 min',
        durationMinutes: 60,
        stepMinutes: 30,
        capacity: 4,
        basePrice: 2400,
        resourceIds: [ids.court1, ids.oldCourt],
        pricingRules: [],
        archivedAt: null,
      },
    ],
    openingHours: [{ weekday: 1, start: '08:00', end: '22:00' }],
    ...over,
  });

export const defaultVenues = (): StubVenue[] => [
  lisbon(),
  venue(ids.porto, 'Porto Tennis Center', { category: 'tennis', status: 'pending' }),
  venue(ids.archived, 'Old Hall', { archivedAt: '2026-11-01T10:00:00.000Z' }),
];
