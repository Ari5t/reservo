import { randomUUID } from 'node:crypto';
import { newEvent } from '@reservo/messaging';
import request from 'supertest';
import { DB, type Database } from '../db/database.module.js';
import {
  type Infra,
  movableClock,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from '../test-support/harness.js';
import { bookingRow, cancelledEvents, insertBooking } from '../test-support/venue-bookings.js';
import { PaymentEventsService } from './payment-events.service.js';

const NOW = '2027-01-14T12:00:00Z';
const TOMORROW = '2027-01-15T18:00:00Z';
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

const [owner, client, venueId] = [randomUUID(), randomUUID(), randomUUID()];
beforeEach(async () => {
  await resetDb(infra);
  infra.catalog.own(venueId, owner);
});

const cancel = async (
  id: string,
  body: object = { reason: 'Court flooded' },
  { sub = owner, role = 'owner' as 'owner' | 'client', venue = venueId } = {},
) =>
  request(app.url)
    .post(`/owner/venues/${venue}/bookings/${id}/cancel`)
    .set('Authorization', `Bearer ${await app.token(sub, role)}`)
    .send(body);
const mine = (status?: string) =>
  insertBooking(infra, venueId, TOMORROW, { userId: client, ...(status && { status }) });
const untouched = async (id: string, status = 'confirmed') => {
  expect((await bookingRow(infra, id)).status).toBe(status);
  expect(await cancelledEvents(infra)).toEqual([]);
};

test.each(['confirmed', 'held'])(
  'the owner cancels a %s booking: stored, announced, and the slot is free',
  async (status) => {
    const id = await mine(status);
    const res = await cancel(id, { reason: '  Court flooded  ' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id,
      status: 'cancelled',
      cancelledBy: 'owner',
      cancelReason: 'Court flooded',
    });
    expect(await cancelledEvents(infra)).toEqual([
      expect.objectContaining({ bookingId: id, cancelledBy: 'owner', reason: 'Court flooded' }),
    ]);
    const row = await bookingRow(infra, id);
    // The exclusion constraint no longer counts it.
    await infra.admin.query(
      `INSERT INTO bookings (user_id, venue_id, service_id, resource_id, period, status, price,
         currency, idempotency_key, request_hash, created_at, updated_at)
       SELECT user_id, venue_id, service_id, resource_id, period, 'held', price, currency,
         'again', request_hash, created_at, updated_at FROM bookings WHERE id = $1`,
      [row.id],
    );
  },
);

test("the client reads who cancelled and why in the venue's cancellation", async () => {
  const id = await mine();
  await cancel(id);
  const res = await request(app.url)
    .get(`/bookings/${id}`)
    .set('Authorization', `Bearer ${await app.token(client)}`);
  expect(res.body).toMatchObject({ cancelledBy: 'owner', cancelReason: 'Court flooded' });
});

test.each([{ reason: ' ' }, {}, { reason: 'a'.repeat(501) }])(
  'a bad reason %j is 400 naming reason',
  async (body) => {
    const id = await mine();
    const res = await cancel(id, body);
    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual([expect.objectContaining({ field: 'reason' })]);
    await untouched(id);
  },
);

test("someone else's venue is 404", async () => {
  const id = await mine();
  expect((await cancel(id, undefined, { sub: randomUUID() })).status).toBe(404);
  await untouched(id);
});

test("a booking of another venue through the owner's address is 404", async () => {
  const id = await insertBooking(infra, randomUUID(), TOMORROW);
  expect((await cancel(id)).status).toBe(404);
  await untouched(id);
});

test('a client token is 403', async () => {
  const id = await mine();
  expect((await cancel(id, undefined, { sub: client, role: 'client' })).status).toBe(403);
  await untouched(id);
});

test('with Catalog down it is 503 and nothing changes', async () => {
  const id = await mine();
  infra.catalog.respondOwner({ status: 500 });
  expect((await cancel(id)).status).toBe(503);
  await untouched(id);
});

test('when the client was first, it stays theirs with no second event', async () => {
  const id = await mine();
  await request(app.url)
    .post(`/bookings/${id}/cancel`)
    .set('Authorization', `Bearer ${await app.token(client)}`)
    .expect(200);
  const res = await cancel(id);
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ cancelledBy: 'client', cancelReason: null });
  const events = await cancelledEvents(infra);
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({ cancelledBy: 'client' });
  expect(events[0]).not.toHaveProperty('reason');
});

test.each(['2027-01-14T11:59:00Z', NOW])(
  'a booking that started at %s is 409 booking-started',
  async (start) => {
    const id = await insertBooking(infra, venueId, start);
    const res = await cancel(id);
    expect(res.status).toBe(409);
    expect(res.body.type).toContain('booking-started');
    await untouched(id);
  },
);

test('an expired hold is 409 booking-expired', async () => {
  const id = await mine('expired');
  const res = await cancel(id);
  expect(res.status).toBe(409);
  expect(res.body.type).toContain('booking-expired');
  await untouched(id, 'expired');
});

test('a card declined records nobody', async () => {
  const id = await mine('held');
  const db = app.app.get<Database>(DB, { strict: false });
  const events = new PaymentEventsService(app.config, db, clock);
  const data = { paymentId: randomUUID(), bookingId: id, reason: 'card_declined' };
  await db.transaction((tx) => events.apply(tx as never, newEvent('payment.failed', 1, data)));
  expect(await bookingRow(infra, id)).toMatchObject({
    status: 'cancelled',
    cancelled_by: null,
    cancel_reason: null,
  });
  const [event] = await cancelledEvents(infra);
  expect(event).not.toHaveProperty('cancelledBy');
  expect(event).not.toHaveProperty('reason');
});
