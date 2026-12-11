import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DB } from '../db/database.module.js';
import {
  type Infra,
  movableClock,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from '../test-support/harness.js';
import { ExpiryWorker } from './expiry-worker.js';

const NOW = '2027-01-10T12:00:00Z';
const clock = movableClock(NOW);
let infra: Infra;
let app: RunningApp;
let worker: ExpiryWorker;

beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra, { clock });
  worker = new ExpiryWorker(app.app.get(DB, { strict: false }), clock);
}, 120_000);
afterAll(async () => {
  await app?.close();
  await infra?.stop();
});
beforeEach(async () => {
  clock.set(NOW);
  await resetDb(infra);
});

const [venueId, serviceId] = [randomUUID(), randomUUID()];
const slotAt = (resourceId: string, hour: number) => ({
  resourceId,
  start: `2027-01-15T${String(hour).padStart(2, '0')}:00:00+00:00`,
  end: `2027-01-15T${String(hour + 1).padStart(2, '0')}:00:00+00:00`,
  price: 2400,
});

/** Holds a fresh slot for the user through the API. */
async function hold(user: string, hour = 18, resourceId = randomUUID()) {
  infra.catalog.offer([slotAt(resourceId, hour)]);
  const res = await request(app.url)
    .post('/bookings')
    .set('Authorization', `Bearer ${await app.token(user)}`)
    .set('Idempotency-Key', randomUUID())
    .send({ venueId, serviceId, resourceId, startsAt: slotAt(resourceId, hour).start });
  expect(res.status).toBe(201);
  return res.body as { id: string };
}
const cancel = async (user: string, id: string) =>
  request(app.url)
    .post(`/bookings/${id}/cancel`)
    .set('Authorization', `Bearer ${await app.token(user)}`);
const events = async (type: string) =>
  (await infra.admin.query('SELECT 1 FROM outbox WHERE type = $1', [type])).rowCount;
const statusOf = async (id: string) =>
  (await infra.admin.query('SELECT status FROM bookings WHERE id = $1', [id])).rows[0]
    .status as string;

describe('cancel', () => {
  test('the owner cancels a hold: 200, cancelled, booking.cancelled recorded', async () => {
    const user = randomUUID();
    const { id } = await hold(user);
    const res = await cancel(user, id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, status: 'cancelled' });
    expect(await events('booking.cancelled')).toBe(1);
  });

  test('cancelling twice is 200 both times with one event', async () => {
    const user = randomUUID();
    const { id } = await hold(user);
    await cancel(user, id);
    const again = await cancel(user, id);
    expect(again.status).toBe(200);
    expect(again.body.status).toBe('cancelled');
    expect(await events('booking.cancelled')).toBe(1);
  });

  test('a confirmed booking can be cancelled', async () => {
    const user = randomUUID();
    const { id } = await hold(user);
    await infra.admin.query("UPDATE bookings SET status = 'confirmed'");
    expect((await cancel(user, id)).status).toBe(200);
    expect(await statusOf(id)).toBe('cancelled');
  });

  test('an expired hold cannot be cancelled: 409, no event', async () => {
    const user = randomUUID();
    const { id } = await hold(user);
    clock.advance(11 * 60_000);
    await worker.tick();
    const res = await cancel(user, id);
    expect(res.status).toBe(409);
    expect(await events('booking.cancelled')).toBe(0);
  });

  test("someone else's booking is 404 and stays as it was", async () => {
    const { id } = await hold(randomUUID());
    const res = await cancel(randomUUID(), id);
    expect(res.status).toBe(404);
    expect(await statusOf(id)).toBe('held');
    expect(await events('booking.cancelled')).toBe(0);
  });

  test('an id that is not a UUID is 404', async () => {
    expect((await cancel(randomUUID(), 'nope')).status).toBe(404);
  });

  test('cancel racing the expiry worker: one transition, one event', async () => {
    for (let round = 0; round < 5; round += 1) {
      const user = randomUUID();
      const { id } = await hold(user, 10 + round);
      clock.advance(11 * 60_000);
      const [cancelled] = await Promise.all([cancel(user, id), worker.tick()]);
      const final = await statusOf(id);
      expect(['cancelled', 'expired']).toContain(final);
      expect(cancelled.status).toBe(final === 'cancelled' ? 200 : 409);
      const { rows } = await infra.admin.query(
        `SELECT type FROM outbox WHERE payload->'data'->>'bookingId' = $1 AND type <> 'booking.held'`,
        [id],
      );
      expect(rows.map((r) => r.type)).toEqual([`booking.${final}`]);
      clock.set(NOW);
    }
  });
});

describe('expiry worker', () => {
  test('a hold is expired once, with one booking.expired, after its time has passed', async () => {
    const { id } = await hold(randomUUID());
    expect(await worker.tick()).toBe(0);
    clock.advance(10 * 60_000 + 1000);
    expect(await worker.tick()).toBe(1);
    expect(await worker.tick()).toBe(0);
    expect(await statusOf(id)).toBe('expired');
    expect(await events('booking.expired')).toBe(1);
  });

  test('two workers over 20 overdue holds record exactly 20 events', async () => {
    for (let i = 0; i < 20; i += 1) await hold(randomUUID());
    clock.advance(11 * 60_000);
    const [a, b] = [
      new ExpiryWorker(app.app.get(DB, { strict: false }), clock),
      new ExpiryWorker(app.app.get(DB, { strict: false }), clock),
    ];
    a.batchSize = b.batchSize = 3;
    const [done1, done2] = await Promise.all([a.tick(), b.tick()]);
    expect(done1 + done2).toBe(20);
    expect(await events('booking.expired')).toBe(20);
    const { rows } = await infra.admin.query(
      "SELECT count(*)::int AS n FROM bookings WHERE status = 'expired'",
    );
    expect(rows[0].n).toBe(20);
  });

  test('a tick that is still running makes the next one a no-op', async () => {
    await hold(randomUUID());
    clock.advance(11 * 60_000);
    const first = worker.tick();
    expect(await worker.tick()).toBe(0);
    expect(await first).toBe(1);
  });
});
