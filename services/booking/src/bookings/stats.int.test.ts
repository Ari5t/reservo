import { randomUUID } from 'node:crypto';
import { bookingStatsJson, ownerStatsJson, type UserRole } from '@reservo/contracts';
import request from 'supertest';
import {
  type Infra,
  movableClock,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from '../test-support/harness.js';

const clock = movableClock('2027-01-31T12:00:00Z');
let infra: Infra;
let app: RunningApp;

beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra, { clock });
}, 120_000);
afterAll(async () => {
  await app?.close();
  await infra?.stop();
});
beforeEach(() => resetDb(infra));

interface Booking {
  venueId?: string;
  status?: string;
  price?: number;
  currency?: string;
  daysAgo?: number;
}

const insert = ({
  venueId = randomUUID(),
  status = 'confirmed',
  price = 2400,
  currency = 'EUR',
  daysAgo = 0,
}: Booking = {}) => {
  const createdAt = new Date(clock().getTime() - daysAgo * 86_400_000);
  return infra.admin.query(
    `INSERT INTO bookings (user_id, venue_id, service_id, resource_id, period, status, price,
       currency, idempotency_key, request_hash, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, $1, gen_random_uuid(),
       tstzrange('2027-02-01T10:00Z', '2027-02-01T11:00Z'), $2, $3, $4, gen_random_uuid()::text,
       'h', $5, $5)`,
    [venueId, status, price, currency, createdAt],
  );
};

const read = async (path: string, role: UserRole, sub: string = randomUUID()) =>
  request(app.url)
    .get(path)
    .set('Authorization', `Bearer ${await app.token(sub, role)}`);

describe('GET /admin/stats', () => {
  test('counts by status, zero included', async () => {
    await insert();
    await insert();
    await insert({ status: 'cancelled' });
    await insert({ status: 'expired' });
    const res = await read('/admin/stats', 'moderator');
    expect(res.status).toBe(200);
    expect(bookingStatsJson.parse(res.body)).toEqual({
      held: 0,
      confirmed: 2,
      cancelled: 1,
      expired: 1,
    });
  });

  test('the default period is 30 days', async () => {
    await insert({ daysAgo: 29 });
    await insert({ daysAgo: 31 });
    expect((await read('/admin/stats', 'admin')).body.confirmed).toBe(1);
    expect((await read('/admin/stats?days=90', 'superadmin')).body.confirmed).toBe(2);
    expect((await read('/admin/stats?days=7', 'admin')).body.confirmed).toBe(0);
  });

  test('an unsupported period is 400 naming days', async () => {
    const res = await read('/admin/stats?days=365', 'admin');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('days');
  });

  test.each(['owner', 'client', 'operator'] as const)('%s gets 403', async (role) => {
    expect((await read('/admin/stats', role)).status).toBe(403);
  });

  test('no token is 401', async () => {
    await request(app.url).get('/admin/stats').expect(401);
  });

  test('answers while Catalog cannot', async () => {
    infra.catalog.respondOwner({ status: 500 });
    infra.catalog.respond({ status: 500 });
    const before = infra.catalog.requests.length;
    expect((await read('/admin/stats', 'admin')).status).toBe(200);
    expect(infra.catalog.requests).toHaveLength(before);
  });
});

describe('GET /owner/stats', () => {
  const ownerId = randomUUID();
  const stats = (query = '') => read(`/owner/stats${query}`, 'owner', ownerId);
  const own = (...names: string[]) =>
    names.map((name) => {
      const id = randomUUID();
      infra.catalog.own(id, ownerId, name);
      return id;
    });

  test('own venues only, with counts and revenue', async () => {
    const [venueId] = own('V');
    const other = randomUUID();
    infra.catalog.own(other, randomUUID(), 'P');
    await insert({ venueId, price: 5000 });
    await insert({ venueId, price: 3000 });
    await insert({ venueId, status: 'cancelled', price: 4000 });
    await insert({ venueId, status: 'expired' });
    await insert({ venueId, price: 9000, daysAgo: 31 });
    await insert({ venueId: other });
    const res = await stats();
    expect(res.status).toBe(200);
    expect(ownerStatsJson.parse(res.body)).toEqual({
      venues: [
        {
          id: venueId,
          name: 'V',
          confirmed: 2,
          cancelled: 1,
          revenue: [{ currency: 'EUR', amount: 8000 }],
        },
      ],
    });
    expect((await stats('?days=90')).body.venues[0]).toMatchObject({ confirmed: 3 });
  });

  test('a venue without bookings, and one with only cancelled ones, have no revenue', async () => {
    const [empty, cancelled] = own('Empty', 'Cancelled');
    await insert({ venueId: cancelled, status: 'cancelled' });
    expect((await stats()).body.venues).toEqual([
      { id: empty, name: 'Empty', confirmed: 0, cancelled: 0, revenue: [] },
      { id: cancelled, name: 'Cancelled', confirmed: 0, cancelled: 1, revenue: [] },
    ]);
  });

  test('currencies are not added together', async () => {
    const [venueId] = own('V');
    await insert({ venueId, price: 80000, currency: 'UAH' });
    await insert({ venueId, price: 2000 });
    expect((await stats()).body.venues[0]).toMatchObject({
      confirmed: 2,
      revenue: [
        { currency: 'EUR', amount: 2000 },
        { currency: 'UAH', amount: 80000 },
      ],
    });
  });

  // Catalog lists archived venues among the owner's own, so Booking keeps whatever it is given.
  test('a venue Catalog marks archived is listed', async () => {
    const venueId = randomUUID();
    infra.catalog.own(venueId, ownerId, 'Closed', { archivedAt: '2027-01-01T00:00:00Z' });
    expect((await stats()).body.venues.map((v: { name: string }) => v.name)).toContain('Closed');
  });

  test('an owner without venues gets an empty list', async () => {
    const res = await read('/owner/stats', 'owner', randomUUID());
    expect(res.body).toEqual({ venues: [] });
  });

  test.each([
    ['fails', { status: 500 }],
    ['refuses', { status: 403 }],
    ['sends something else', { status: 200, body: { nope: 1 } }],
    ['does not answer', { status: 200, hang: true }],
  ])('503 when Catalog %s', async (_what, answer) => {
    infra.catalog.respondOwner(answer);
    expect((await stats()).status).toBe(503);
  });

  test('an unsupported period is 400', async () => {
    expect((await stats('?days=1')).status).toBe(400);
  });

  test.each(['client', 'admin', 'superadmin', 'moderator'] as const)(
    '%s gets 403',
    async (role) => {
      expect((await read('/owner/stats', role)).status).toBe(403);
    },
  );

  test('no token is 401', async () => {
    await request(app.url).get('/owner/stats').expect(401);
  });
});
