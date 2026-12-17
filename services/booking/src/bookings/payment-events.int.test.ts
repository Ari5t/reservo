import { randomUUID } from 'node:crypto';
import { newEvent } from '@reservo/messaging';
import request from 'supertest';
import {
  type Infra,
  publishEvent,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from '../test-support/harness.js';
import { waitFor } from '../test-support/wait.js';

let infra: Infra;
let app: RunningApp;
beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra, { background: true });
}, 120_000);
afterAll(async () => {
  await app?.close();
  await infra?.stop();
});
beforeEach(() => resetDb(infra));

const [venueId, serviceId] = [randomUUID(), randomUUID()];
const slot = (resourceId: string) => ({
  resourceId,
  start: '2027-01-15T18:00:00+00:00',
  end: '2027-01-15T19:00:00+00:00',
  price: 2400,
});

/** Holds a slot through the API. */
async function hold(resourceId = randomUUID()) {
  infra.catalog.offer([slot(resourceId)]);
  const user = randomUUID();
  const res = await request(app.url)
    .post('/bookings')
    .set('Authorization', `Bearer ${await app.token(user)}`)
    .set('Idempotency-Key', randomUUID())
    .send({ venueId, serviceId, resourceId, startsAt: slot(resourceId).start });
  expect(res.status).toBe(201);
  return { id: res.body.id as string, resourceId, user };
}
const succeeded = (bookingId: string) =>
  newEvent('payment.succeeded', 1, {
    paymentId: randomUUID(),
    bookingId,
    amount: 2400,
    currency: 'EUR',
  });
const failed = (bookingId: string) =>
  newEvent('payment.failed', 1, { paymentId: randomUUID(), bookingId, reason: 'card_declined' });

const statusOf = async (id: string) =>
  (await infra.admin.query('SELECT status FROM bookings WHERE id = $1', [id])).rows[0]
    .status as string;
const recorded = async (type: string) =>
  (await infra.admin.query('SELECT 1 FROM outbox WHERE type = $1', [type])).rowCount;
const processed = (n: number) =>
  waitFor(async () => ((await infra.admin.query('SELECT 1 FROM inbox')).rowCount ?? 0) >= n);

test('paid in time: confirmed, one booking.confirmed', async () => {
  const { id } = await hold();
  await publishEvent(infra, succeeded(id));
  await waitFor(async () => (await statusOf(id)) === 'confirmed');
  expect(await recorded('booking.confirmed')).toBe(1);
});

test('paid after expiry: stays expired, nothing recorded', async () => {
  const { id } = await hold();
  await infra.admin.query("UPDATE bookings SET status = 'expired' WHERE id = $1", [id]);
  await publishEvent(infra, succeeded(id));
  await processed(1);
  expect(await statusOf(id)).toBe('expired');
  expect(await recorded('booking.confirmed')).toBe(0);
});

test('a redelivered payment confirms once', async () => {
  const { id } = await hold();
  const event = succeeded(id);
  await publishEvent(infra, event);
  await publishEvent(infra, event);
  await waitFor(async () => (await statusOf(id)) === 'confirmed');
  await publishEvent(infra, succeeded(id));
  await processed(2);
  expect(await recorded('booking.confirmed')).toBe(1);
});

test('card declined: cancelled, one booking.cancelled, the slot can be booked again', async () => {
  const { id, resourceId } = await hold();
  await publishEvent(infra, failed(id));
  await waitFor(async () => (await statusOf(id)) === 'cancelled');
  expect(await recorded('booking.cancelled')).toBe(1);
  await hold(resourceId);
});
