import { randomUUID } from 'node:crypto';
import type { UserRole } from '@reservo/contracts';
import request from 'supertest';
import {
  type Infra,
  movableClock,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from '../test-support/harness.js';
import { bookingRow, cancelledEvents, insertBooking } from '../test-support/venue-bookings.js';

const NOW = '2027-01-14T12:00:00Z';
const TOMORROW = '2027-01-15T18:00:00Z';
const clock = movableClock(NOW);
let infra: Infra;
let app: RunningApp;

beforeAll(async () => {
  infra = await startInfra();
  // Nothing listens there: every staff route has to work without Catalog.
  app = await startApp(infra, { clock, env: { CATALOG_URL: 'http://127.0.0.1:1' } });
}, 120_000);
afterAll(async () => {
  await app?.close();
  await infra?.stop();
});
beforeEach(() => resetDb(infra));

const venueId = randomUUID();
const REASON = 'Venue closed';
const bearer = async (role: UserRole, sub: string = randomUUID()) =>
  `Bearer ${await app.token(sub, role)}`;
const list = async (role: UserRole = 'admin') =>
  request(app.url)
    .get(`/admin/venues/${venueId}/bookings`)
    .set('Authorization', await bearer(role));
const cancel = async (id: string, role: UserRole = 'admin', body: object = { reason: REASON }) =>
  request(app.url)
    .post(`/admin/venues/${venueId}/bookings/${id}/cancel`)
    .set('Authorization', await bearer(role))
    .send(body);
const cancelAll = async (role: UserRole = 'admin', body: object = { reason: REASON }) =>
  request(app.url)
    .post(`/admin/venues/${venueId}/bookings/cancel`)
    .set('Authorization', await bearer(role))
    .send(body);
const statuses = async () =>
  (
    await infra.admin.query(
      'SELECT status, count(*)::int AS n FROM bookings GROUP BY status ORDER BY status',
    )
  ).rows;
/** `count` confirmed future bookings of the venue, each on its own resource. */
const seed = (count: number) =>
  infra.admin.query(
    `INSERT INTO bookings (user_id, venue_id, service_id, resource_id, period, status, price,
       currency, idempotency_key, request_hash, created_at, updated_at)
     SELECT gen_random_uuid(), $1, $1, gen_random_uuid(), tstzrange($2, $3), 'confirmed', 2400,
       'EUR', gen_random_uuid()::text, 'h', now(), now()
     FROM generate_series(1, $4)`,
    [venueId, TOMORROW, '2027-01-15T19:00:00Z', count],
  );

test.each(['admin', 'superadmin'] as const)('%s lists the bookings by start time', async (role) => {
  const evening = await insertBooking(infra, venueId, TOMORROW);
  const morning = await insertBooking(infra, venueId, '2027-01-15T10:00:00Z');
  await insertBooking(infra, randomUUID(), TOMORROW);
  const res = await list(role);
  expect(res.status).toBe(200);
  expect(res.body.items.map((b: { id: string }) => b.id)).toEqual([morning, evening]);
});

test.each(['owner', 'client', 'moderator', 'operator'] as const)(
  '%s is 403 on every staff route and nothing changes',
  async (role) => {
    const id = await insertBooking(infra, venueId, TOMORROW);
    expect((await list(role)).status).toBe(403);
    expect((await cancel(id, role)).status).toBe(403);
    expect((await cancelAll(role)).status).toBe(403);
    expect((await bookingRow(infra, id)).status).toBe('confirmed');
    expect(await cancelledEvents(infra)).toEqual([]);
  },
);

test.each(['admin', 'superadmin'] as const)('%s cancels one booking', async (role) => {
  const id = await insertBooking(infra, venueId, TOMORROW);
  const res = await cancel(id, role);
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({
    status: 'cancelled',
    cancelledBy: 'staff',
    cancelReason: REASON,
  });
  expect(await cancelledEvents(infra)).toEqual([
    expect.objectContaining({ bookingId: id, cancelledBy: 'staff', reason: REASON }),
  ]);
});

test('a single cancellation needs a reason, a known booking and one not started', async () => {
  const id = await insertBooking(infra, venueId, TOMORROW);
  expect((await cancel(id, 'admin', { reason: ' ' })).status).toBe(400);
  expect((await cancel(randomUUID())).status).toBe(404);
  const started = await insertBooking(infra, venueId, '2027-01-14T11:59:00Z');
  expect((await cancel(started)).body.type).toContain('booking-started');
  expect(await cancelledEvents(infra)).toEqual([]);
});

test("cancel all takes only the venue's held and confirmed future bookings; a repeat takes none", async () => {
  const due = [
    await insertBooking(infra, venueId, TOMORROW),
    await insertBooking(infra, venueId, TOMORROW),
    await insertBooking(infra, venueId, TOMORROW, { status: 'held' }),
  ];
  const kept = [
    await insertBooking(infra, venueId, '2027-01-13T18:00:00Z'),
    await insertBooking(infra, venueId, TOMORROW, { status: 'expired' }),
    await insertBooking(infra, randomUUID(), TOMORROW),
  ];
  const res = await cancelAll();
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ cancelled: 3 });
  const events = await cancelledEvents(infra);
  expect(events.map((e) => e.bookingId).sort()).toEqual([...due].sort());
  expect(events.every((e) => e.reason === REASON && e.cancelledBy === 'staff')).toBe(true);
  for (const id of kept) expect((await bookingRow(infra, id)).status).not.toBe('cancelled');

  expect((await cancelAll()).body).toEqual({ cancelled: 0 });
  expect(await cancelledEvents(infra)).toHaveLength(3);
});

test('cancel all needs a reason', async () => {
  await insertBooking(infra, venueId, TOMORROW);
  expect((await cancelAll('superadmin', {})).status).toBe(400);
  expect(await cancelledEvents(infra)).toEqual([]);
});

test('250 bookings are cancelled over several batches with 250 events', async () => {
  await seed(250);
  expect((await cancelAll()).body).toEqual({ cancelled: 250 });
  expect(await statuses()).toEqual([{ status: 'cancelled', n: 250 }]);
  const events = await cancelledEvents(infra);
  expect(new Set(events.map((e) => e.bookingId)).size).toBe(250);
  expect(events).toHaveLength(250);
});

test('a run that fails after its first batch keeps it, and a repeat finishes the rest', async () => {
  await seed(150);
  // The last id in order is in the second batch.
  await infra.admin.query(`
    CREATE FUNCTION break_last() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.id = (SELECT id FROM bookings ORDER BY id DESC LIMIT 1) THEN
        RAISE EXCEPTION 'broken on purpose';
      END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER break_last BEFORE UPDATE ON bookings
      FOR EACH ROW EXECUTE FUNCTION break_last();
  `);
  try {
    expect((await cancelAll()).status).toBe(500);
    expect(await statuses()).toEqual([
      { status: 'cancelled', n: 100 },
      { status: 'confirmed', n: 50 },
    ]);
    expect(await cancelledEvents(infra)).toHaveLength(100);
  } finally {
    await infra.admin.query('DROP TRIGGER break_last ON bookings; DROP FUNCTION break_last()');
  }
  expect((await cancelAll()).body).toEqual({ cancelled: 50 });
  const events = await cancelledEvents(infra);
  expect(events).toHaveLength(150);
  expect(new Set(events.map((e) => e.bookingId)).size).toBe(150);
});

test('a client cancelling meanwhile leaves exactly one event for that booking', async () => {
  for (let round = 0; round < 5; round += 1) {
    await resetDb(infra);
    await seed(30);
    const userId = randomUUID();
    const id = await insertBooking(infra, venueId, TOMORROW, { userId });
    const [bulk, own] = await Promise.all([
      cancelAll(),
      request(app.url)
        .post(`/bookings/${id}/cancel`)
        .set('Authorization', await bearer('client', userId)),
    ]);
    expect(own.status).toBe(200);
    const events = await cancelledEvents(infra);
    expect(events).toHaveLength(31);
    expect(events.filter((e) => e.bookingId === id)).toHaveLength(1);
    expect(bulk.body.cancelled).toBe(own.body.cancelledBy === 'client' ? 30 : 31);
  }
});
