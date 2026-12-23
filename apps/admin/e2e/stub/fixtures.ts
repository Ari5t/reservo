import type { paths } from '@reservo/api-client';

// Typed by the gateway's OpenAPI document: a contract change breaks the type check here.
type Body<P extends keyof paths, M extends keyof paths[P], S extends number> = paths[P][M] extends {
  responses: Record<S, { content: { 'application/json': infer B } }>;
}
  ? B
  : never;

export type Venue = Body<'/admin/venues/{venueId}', 'get', 200>;
export type VenueSummary = Body<'/admin/venues', 'get', 200>['items'][number];
export type Booking = Body<'/admin/venues/{venueId}/bookings', 'get', 200>['items'][number];
export type User = Body<'/admin/users', 'get', 200>['items'][number];
export type Staff = Body<'/admin/staff', 'get', 200>['items'][number];
export type Tokens = Body<'/auth/login', 'post', 200>;
export type StubVenue = Venue & { createdAt: string };

export interface Account {
  id: string;
  email: string;
  role: User['role'] | Staff['role'];
  password: string;
  /** The password is temporary. */
  mustChange: boolean;
  createdAt: string;
  blockedAt: string | null;
}

export const PASSWORD = 'correct-password-1';
export const TEMPORARY = 'temporary-pass-1';

export const ids = {
  superadmin: '00000000-0000-4000-8000-000000000001',
  admin: '00000000-0000-4000-8000-000000000002',
  moderator: '00000000-0000-4000-8000-000000000003',
  owner: '00000000-0000-4000-8000-000000000004',
  spam: '00000000-0000-4000-8000-000000000005',
  client: '00000000-0000-4000-8000-000000000006',
  newModerator: '00000000-0000-4000-8000-000000000007',
  gone: '00000000-0000-4000-8000-000000000008',
  olderPending: 'aaaaaaaa-0000-4000-8000-000000000001',
  newerPending: 'aaaaaaaa-0000-4000-8000-000000000002',
  active: 'aaaaaaaa-0000-4000-8000-000000000003',
  suspended: 'aaaaaaaa-0000-4000-8000-000000000004',
  unknown: 'aaaaaaaa-0000-4000-8000-00000000ffff',
  court: 'cccccccc-0000-4000-8000-000000000001',
  oldCourt: 'cccccccc-0000-4000-8000-000000000002',
  service: 'dddddddd-0000-4000-8000-000000000001',
} as const;

export function defaultAccounts(): Account[] {
  const account = (
    id: string,
    email: string,
    role: Account['role'],
    day: number,
    over: Partial<Account> = {},
  ): Account => ({
    id,
    email,
    role,
    password: PASSWORD,
    mustChange: false,
    createdAt: `2026-11-${String(day).padStart(2, '0')}T10:00:00.000Z`,
    blockedAt: null,
    ...over,
  });
  return [
    account(ids.superadmin, 'superadmin@reservo.local', 'superadmin', 1),
    account(ids.admin, 'admin@reservo.local', 'admin', 2),
    account(ids.moderator, 'moderator@reservo.local', 'moderator', 3),
    account(ids.owner, 'owner@reservo.local', 'owner', 4),
    account(ids.spam, 'spam@example.com', 'owner', 5),
    account(ids.client, 'client@reservo.local', 'client', 6),
    account(ids.newModerator, 'new-moderator@reservo.local', 'moderator', 7, {
      password: TEMPORARY,
      mustChange: true,
    }),
    account(ids.gone, 'gone@reservo.local', 'moderator', 8, {
      blockedAt: '2026-11-09T10:00:00.000Z',
    }),
  ];
}

function venue(
  id: string,
  name: string,
  ownerId: string,
  status: Venue['status'],
  day: number,
  over: Partial<StubVenue> = {},
): StubVenue {
  return {
    id,
    name,
    category: 'padel',
    timeZone: 'Europe/Lisbon',
    currency: 'EUR',
    attributes: { city: 'Lisbon' },
    revision: 1,
    status,
    statusReason: null,
    archivedAt: null,
    ownerId,
    createdAt: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`,
    resources: [{ id: ids.court, name: 'Court 1', attributes: {}, archivedAt: null }],
    services: [
      {
        id: ids.service,
        name: 'Padel 60 min',
        durationMinutes: 60,
        stepMinutes: 30,
        capacity: 4,
        basePrice: 2400,
        resourceIds: [ids.court],
        pricingRules: [],
        archivedAt: null,
      },
    ],
    openingHours: [{ weekday: 1, start: '08:00', end: '22:00' }],
    exceptions: [],
    ...over,
  };
}

/** Deliberately not in creation order: the list sorts them. */
export function defaultVenues(): StubVenue[] {
  return [
    venue(ids.newerPending, 'Belem Padel', ids.owner, 'pending', 5),
    venue(ids.olderPending, 'Alfama Courts', ids.spam, 'pending', 1),
    venue(ids.active, 'Lisbon Padel Club', ids.owner, 'active', 2),
    venue(ids.suspended, 'Porto Tennis', ids.spam, 'suspended', 3, {
      statusReason: 'owner_blocked',
    }),
  ];
}
