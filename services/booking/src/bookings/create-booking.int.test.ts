import { randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  type Infra,
  movableClock,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from '../test-support/harness.js';

const NOW = '2027-01-10T12:00:00Z';
const clock = movableClock(NOW);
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
beforeEach(async () => {
  clock.set(NOW);
  await resetDb(infra);
});

const [venueId, serviceId, courtA] = [randomUUID(), randomUUID(), randomUUID()];
const slot = (resourceId: string, start: string, end: string, price = 2400) => ({
  resourceId,
  start,
  end,
  price,
});
const SIX_PM = slot(courtA, '2027-01-15T18:00:00+00:00', '2027-01-15T19:00:00+00:00');
const SEVEN_PM = slot(courtA, '2027-01-15T19:00:00+00:00', '2027-01-15T20:00:00+00:00');
const body = (startsAt = '2027-01-15T18:00:00+00:00', resourceId = courtA) => ({
  venueId,
  serviceId,
  resourceId,
  startsAt,
});

async function post(
  user: string,
  data: object,
  key: string | null = randomUUID(),
  role = 'client',
) {
  const req = request(app.url)
    .post('/bookings')
    .set('Authorization', `Bearer ${await app.token(user, role as 'client')}`);
  if (key) req.set('Idempotency-Key', key);
  return req.send(data);
}
const rows = async (sql = 'SELECT * FROM bookings') => (await infra.admin.query(sql)).rows;
const outboxTypes = async () =>
  (await rows('SELECT type FROM outbox ORDER BY seq')).map((r) => r.type as string);

describe('hold a slot', () => {
  test('a free slot is held for ten minutes and booking.held is recorded', async () => {
    infra.catalog.offer([SIX_PM]);
    const user = randomUUID();
    const res = await post(user, body()).then((r) => r);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      venueId,
      serviceId,
      resourceId: courtA,
      startsAt: '2027-01-15T18:00:00.000Z',
      endsAt: '2027-01-15T19:00:00.000Z',
      status: 'held',
      price: 2400,
      currency: 'EUR',
      holdExpiresAt: '2027-01-10T12:10:00.000Z',
    });
    const [event] = await rows("SELECT payload FROM outbox WHERE type = 'booking.held'");
    expect(event.payload.data).toMatchObject({
      bookingId: res.body.id,
      userId: user,
      price: 2400,
      currency: 'EUR',
      holdExpiresAt: '2027-01-10T12:10:00.000Z',
    });
  });

  test('a slot Catalog does not offer is 409 slot-unavailable and nothing is stored', async () => {
    infra.catalog.offer([SEVEN_PM]);
    const res = await post(randomUUID(), body());
    expect(res.status).toBe(409);
    expect(res.headers['content-type']).toMatch(/problem\+json/);
    expect(res.body.type).toBe('slot-unavailable');
    expect(await rows()).toHaveLength(0);
    expect(await outboxTypes()).toEqual([]);
  });

  test('an unknown venue or service is 422', async () => {
    infra.catalog.respond({ status: 404 });
    expect((await post(randomUUID(), body())).status).toBe(422);
    infra.catalog.respond({ status: 400 });
    expect((await post(randomUUID(), body())).status).toBe(422);
    expect(await rows()).toHaveLength(0);
  });

  test.each([
    ['a missing startsAt', { venueId, serviceId, resourceId: courtA }, 'startsAt'],
    ['a timestamp without offset', body('2027-01-15T18:00:00'), 'startsAt'],
    ['an extra field', { ...body(), price: 1 }, 'price'],
  ])('%s is 400 naming the field', async (_name, data, field) => {
    const res = await post(randomUUID(), data);
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e: { field: string }) => e.field)).toContain(field);
  });

  test('a missing Idempotency-Key is 400', async () => {
    infra.catalog.offer([SIX_PM]);
    const res = await post(randomUUID(), body(), null);
    expect(res.status).toBe(400);
    expect(await rows()).toHaveLength(0);
  });

  test('Catalog errors and silence are 503 and store nothing', async () => {
    infra.catalog.respond({ status: 500 });
    expect((await post(randomUUID(), body())).status).toBe(503);
    infra.catalog.respond({ status: 200, hang: true });
    expect((await post(randomUUID(), body())).status).toBe(503);
    expect(await rows()).toHaveLength(0);
  });

  test('an owner token is 403 and Catalog is not asked', async () => {
    infra.catalog.offer([SIX_PM]);
    const before = infra.catalog.requests.length;
    const res = await post(randomUUID(), body(), randomUUID(), 'owner');
    expect(res.status).toBe(403);
    expect(infra.catalog.requests.length).toBe(before);
  });
});

describe('no overlapping active bookings', () => {
  test('100 clients posting one slot at once: exactly one 201, the rest 409', async () => {
    infra.catalog.offer([SIX_PM]);
    // Catalog answers all at once, so the inserts reach Postgres together.
    infra.catalog.delayMs = 300;
    const results = await Promise.all(
      Array.from({ length: 100 }, () => post(randomUUID(), body())),
    );
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    // Compared whole, so a failure shows what came instead of 409.
    expect(statuses.filter((s) => s !== 201)).toEqual(Array(99).fill(409));
    expect(await rows("SELECT id FROM bookings WHERE status = 'held'")).toHaveLength(1);
    expect(await outboxTypes()).toEqual(['booking.held']);
  });

  test('attempts on one resource take turns: a held advisory lock makes the next one wait', async () => {
    infra.catalog.offer([SIX_PM]);
    const holder = await infra.admin.connect();
    await holder.query('BEGIN');
    await holder.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [courtA]);
    let done = false;
    const pending = post(randomUUID(), body()).then((res) => {
      done = true;
      return res;
    });
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(done).toBe(false);
    await holder.query('COMMIT');
    holder.release();
    expect((await pending).status).toBe(201);
  });

  test('a booking that starts when another ends is fine', async () => {
    infra.catalog.offer([SIX_PM, SEVEN_PM]);
    expect((await post(randomUUID(), body())).status).toBe(201);
    expect((await post(randomUUID(), body('2027-01-15T19:00:00+00:00'))).status).toBe(201);
  });

  test('a cancelled booking releases its slot', async () => {
    infra.catalog.offer([SIX_PM]);
    expect((await post(randomUUID(), body())).status).toBe(201);
    await infra.admin.query("UPDATE bookings SET status = 'cancelled'");
    expect((await post(randomUUID(), body())).status).toBe(201);
  });
});

describe('overdue holds', () => {
  test('a hold that ran out but is not swept yet does not block the slot', async () => {
    infra.catalog.offer([SIX_PM]);
    const first = await post(randomUUID(), body());
    clock.advance(10 * 60_000 + 1000);
    const second = await post(randomUUID(), body());
    expect(second.status).toBe(201);
    const [old] = await rows(`SELECT status FROM bookings WHERE id = '${first.body.id}'`);
    expect(old.status).toBe('expired');
    expect(await outboxTypes()).toEqual(['booking.held', 'booking.expired', 'booking.held']);
  });

  test('a hold that is still running blocks it', async () => {
    infra.catalog.offer([SIX_PM]);
    await post(randomUUID(), body());
    clock.advance(9 * 60_000);
    expect((await post(randomUUID(), body())).status).toBe(409);
  });
});

describe('idempotent creation', () => {
  test('a repeat with the same key and body returns the same booking', async () => {
    infra.catalog.offer([SIX_PM]);
    const user = randomUUID();
    const key = randomUUID();
    const first = await post(user, body(), key);
    // The same instant written with another offset still matches.
    const again = await post(user, body('2027-01-15T19:00:00+01:00'), key);
    expect(again.status).toBe(201);
    expect(again.body.id).toBe(first.body.id);
    expect(await rows()).toHaveLength(1);
    expect(await outboxTypes()).toEqual(['booking.held']);
  });

  test('the same key with another slot is 422', async () => {
    infra.catalog.offer([SIX_PM, SEVEN_PM]);
    const user = randomUUID();
    const key = randomUUID();
    await post(user, body(), key);
    const res = await post(user, body('2027-01-15T19:00:00+00:00'), key);
    expect(res.status).toBe(422);
    expect(await rows()).toHaveLength(1);
  });

  test('another user with the same key gets their own booking', async () => {
    infra.catalog.offer([SIX_PM, SEVEN_PM]);
    const key = randomUUID();
    const u = await post(randomUUID(), body(), key);
    const v = await post(randomUUID(), body('2027-01-15T19:00:00+00:00'), key);
    expect(v.status).toBe(201);
    expect(v.body.id).not.toBe(u.body.id);
  });

  test('two concurrent posts with one key make one booking', async () => {
    infra.catalog.offer([SIX_PM]);
    const user = randomUUID();
    const key = randomUUID();
    const [a, b] = await Promise.all([post(user, body(), key), post(user, body(), key)]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.id).toBe(b.body.id);
    expect(await rows()).toHaveLength(1);
    expect(await outboxTypes()).toEqual(['booking.held']);
  });
});
