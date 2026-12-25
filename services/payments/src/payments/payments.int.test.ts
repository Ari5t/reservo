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
import { intentEvent, signWebhook } from '../test-support/webhooks.js';

let infra: Infra;
let app: RunningApp;
beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra, { background: true });
});
afterAll(async () => {
  await app?.close();
  await infra?.stop();
});
beforeEach(async () => {
  await resetDb(infra);
});

const period = (bookingId: string) => ({
  bookingId,
  venueId: randomUUID(),
  resourceId: randomUUID(),
  startsAt: '2027-01-15T18:00:00Z',
  endsAt: '2027-01-15T19:30:00Z',
});
const held = (bookingId: string, userId = randomUUID()) =>
  newEvent('booking.held', 1, {
    ...period(bookingId),
    userId,
    holdExpiresAt: '2027-01-15T17:10:00Z',
    price: 2400,
    currency: 'EUR',
  });
const ended = (type: 'booking.expired' | 'booking.cancelled', bookingId: string) =>
  newEvent(type, 1, period(bookingId));

interface Row {
  id: string;
  status: string;
  intent_id: string | null;
  client_secret: string | null;
  booking_ended: boolean;
  amount: number | null;
  currency: string | null;
}
const payment = async (bookingId: string): Promise<Row | undefined> =>
  (await infra.admin.query('SELECT * FROM payments WHERE booking_id = $1', [bookingId])).rows[0];
const count = async (sql: string, params: unknown[] = []): Promise<number> =>
  (await infra.admin.query(sql, params)).rows[0].n;
const outboxCount = (type: string, bookingId: string) =>
  count(
    "SELECT count(*)::int AS n FROM outbox WHERE type = $1 AND payload->'data'->>'bookingId' = $2",
    [type, bookingId],
  );
const processed = (n: number) =>
  waitFor(async () => (await count('SELECT count(*)::int AS n FROM inbox')) >= n);

/** Holds a booking and waits until its payment has an Intent. */
async function hold(userId = randomUUID()) {
  const bookingId = randomUUID();
  await publishEvent(infra, held(bookingId, userId));
  await waitFor(async () => Boolean((await payment(bookingId))?.intent_id));
  return { bookingId, userId, row: (await payment(bookingId))! };
}
const webhook = (type: string, intentId: string, options?: Parameters<typeof intentEvent>[2]) => {
  const { body, signature } = signWebhook(intentEvent(type, intentId, options));
  return request(app.url)
    .post('/payments/webhooks/stripe')
    .set('content-type', 'application/json')
    .set('stripe-signature', signature)
    .send(body);
};

describe('Intent per held booking', () => {
  test('hold gets an Intent', async () => {
    const { bookingId, row } = await hold();
    expect(row).toMatchObject({ status: 'pending', amount: 2400, currency: 'EUR' });
    expect(row.intent_id).toMatch(/^pi_stub_/);
    expect(row.client_secret).toContain('_secret_');
    const [call] = infra.stripe.callsOf('create');
    expect(call).toMatchObject({ idempotencyKey: `intent:${bookingId}` });
    expect(call?.params).toMatchObject({
      amount: '2400',
      currency: 'eur',
      'metadata[bookingId]': bookingId,
      'metadata[paymentId]': row.id,
    });
  });

  test('redelivered hold: one payment, one Intent', async () => {
    const bookingId = randomUUID();
    const event = held(bookingId);
    await publishEvent(infra, event);
    await publishEvent(infra, event);
    // A second event for the same booking (a different message) is skipped too.
    await publishEvent(infra, held(bookingId));
    await processed(2);
    expect(await count('SELECT count(*)::int AS n FROM payments')).toBe(1);
    expect(infra.stripe.callsOf('create')).toHaveLength(1);
  });

  test('Stripe unavailable: nothing stored, then one payment after the retry', async () => {
    infra.stripe.failNext('create', { status: 500 });
    const bookingId = randomUUID();
    await publishEvent(infra, held(bookingId));
    await waitFor(async () => infra.stripe.callsOf('create').length >= 1);
    expect(await payment(bookingId)).toBeUndefined();
    await waitFor(async () => Boolean((await payment(bookingId))?.intent_id));
    expect(await count('SELECT count(*)::int AS n FROM payments')).toBe(1);
    const keys = infra.stripe.callsOf('create').map((c) => c.idempotencyKey);
    expect(keys).toEqual([`intent:${bookingId}`, `intent:${bookingId}`]);
  });
});

describe('GET /payments', () => {
  test('pending payment shows its client secret', async () => {
    const { bookingId, userId, row } = await hold();
    const res = await request(app.url)
      .get('/payments')
      .query({ bookingId })
      .set('authorization', `Bearer ${await app.token(userId)}`)
      .expect(200);
    expect(res.body).toEqual({
      id: row.id,
      bookingId,
      status: 'pending',
      amount: 2400,
      currency: 'EUR',
      clientSecret: row.client_secret,
    });
  });

  test('not created yet is 404', async () => {
    const userId = randomUUID();
    await request(app.url)
      .get('/payments')
      .query({ bookingId: randomUUID() })
      .set('authorization', `Bearer ${await app.token(userId)}`)
      .expect(404);
  });

  test("someone else's payment is 404", async () => {
    const { bookingId } = await hold();
    await request(app.url)
      .get('/payments')
      .query({ bookingId })
      .set('authorization', `Bearer ${await app.token(randomUUID())}`)
      .expect(404);
  });

  test('a paid booking hides the secret', async () => {
    const { bookingId, userId, row } = await hold();
    await webhook('payment_intent.succeeded', row.intent_id!).expect(200);
    const res = await request(app.url)
      .get('/payments')
      .query({ bookingId })
      .set('authorization', `Bearer ${await app.token(userId)}`)
      .expect(200);
    expect(res.body.status).toBe('succeeded');
    expect(res.body).not.toHaveProperty('clientSecret');
  });

  test('a missing or malformed bookingId is 400', async () => {
    const auth = `Bearer ${await app.token(randomUUID())}`;
    await request(app.url).get('/payments').set('authorization', auth).expect(400);
    await request(app.url)
      .get('/payments')
      .query({ bookingId: 'nope' })
      .set('authorization', auth)
      .expect(400);
  });

  test('an owner token is 403', async () => {
    await request(app.url)
      .get('/payments')
      .query({ bookingId: randomUUID() })
      .set('authorization', `Bearer ${await app.token(randomUUID(), 'owner')}`)
      .expect(403);
  });
});

describe('webhook', () => {
  test('forged event: wrong or missing signature is 400 and changes nothing', async () => {
    const { bookingId, row } = await hold();
    const body = JSON.stringify(intentEvent('payment_intent.succeeded', row.intent_id!));
    await request(app.url)
      .post('/payments/webhooks/stripe')
      .set('content-type', 'application/json')
      .set('stripe-signature', signWebhook({ other: true }).signature)
      .send(body)
      .expect(400);
    await request(app.url)
      .post('/payments/webhooks/stripe')
      .set('content-type', 'application/json')
      .send(body)
      .expect(400);
    expect((await payment(bookingId))?.status).toBe('pending');
    expect(await count('SELECT count(*)::int AS n FROM stripe_events')).toBe(0);
  });

  test('the same event twice: both 200, one payment.succeeded', async () => {
    const { bookingId, row } = await hold();
    const { body, signature } = signWebhook(
      intentEvent('payment_intent.succeeded', row.intent_id!),
    );
    const send = () =>
      request(app.url)
        .post('/payments/webhooks/stripe')
        .set('content-type', 'application/json')
        .set('stripe-signature', signature)
        .send(body);
    await send().expect(200);
    await send().expect(200);
    expect(await outboxCount('payment.succeeded', bookingId)).toBe(1);
  });

  test('an unhandled type is 200 and changes nothing', async () => {
    const { bookingId, row } = await hold();
    await webhook('charge.updated', row.intent_id!).expect(200);
    expect((await payment(bookingId))?.status).toBe('pending');
    expect(await outboxCount('payment.succeeded', bookingId)).toBe(0);
  });

  test('an unknown Intent is 200 and changes nothing', async () => {
    await webhook('payment_intent.succeeded', 'pi_unknown').expect(200);
    expect(await count('SELECT count(*)::int AS n FROM payments')).toBe(0);
  });

  test('card accepted: succeeded, secret cleared, payment.succeeded recorded', async () => {
    const { bookingId, row } = await hold();
    const res = await webhook('payment_intent.succeeded', row.intent_id!).expect(200);
    expect(res.body).toEqual({ received: true });
    expect(await payment(bookingId)).toMatchObject({ status: 'succeeded', client_secret: null });
    const { rows } = await infra.admin.query(
      "SELECT payload FROM outbox WHERE type = 'payment.succeeded'",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].payload.data).toEqual({
      paymentId: row.id,
      bookingId,
      amount: 2400,
      currency: 'EUR',
    });
  });

  test('card declined: failed with the reason, payment.failed recorded', async () => {
    const { bookingId, row } = await hold();
    await webhook('payment_intent.payment_failed', row.intent_id!, {
      error: { code: 'card_declined', message: 'Your card was declined.' },
    }).expect(200);
    expect(await payment(bookingId)).toMatchObject({ status: 'failed', client_secret: null });
    const { rows } = await infra.admin.query(
      "SELECT payload FROM outbox WHERE type = 'payment.failed'",
    );
    expect(rows[0].payload.data).toEqual({
      paymentId: row.id,
      bookingId,
      reason: 'card_declined',
    });
  });
});

describe('booking ends', () => {
  test('hold expires unpaid: the Intent is cancelled', async () => {
    const { bookingId, row } = await hold();
    await publishEvent(infra, ended('booking.expired', bookingId));
    await waitFor(async () => (await payment(bookingId))?.status === 'cancelled');
    const [call] = infra.stripe.callsOf('cancel');
    expect(call).toMatchObject({ intentId: row.intent_id, idempotencyKey: `cancel:${row.id}` });
    expect(await payment(bookingId)).toMatchObject({ booking_ended: true, client_secret: null });
  });

  test('the end arrives before the hold: no Intent is created', async () => {
    const bookingId = randomUUID();
    await publishEvent(infra, ended('booking.cancelled', bookingId));
    await waitFor(async () => (await payment(bookingId))?.status === 'cancelled');
    await publishEvent(infra, held(bookingId));
    await processed(2);
    expect(infra.stripe.callsOf('create')).toHaveLength(0);
    expect(await count('SELECT count(*)::int AS n FROM payments')).toBe(1);
  });

  test('payment after expiry: cancel refused as charged, the webhook refunds', async () => {
    const { bookingId, row } = await hold();
    infra.stripe.failNext('cancel', { status: 402, code: 'payment_intent_unexpected_state' });
    await publishEvent(infra, ended('booking.expired', bookingId));
    await waitFor(async () => (await payment(bookingId))?.booking_ended === true);
    expect((await payment(bookingId))?.status).toBe('pending');

    await webhook('payment_intent.succeeded', row.intent_id!).expect(200);
    expect((await payment(bookingId))?.status).toBe('refunded');
    expect(infra.stripe.callsOf('refund')).toHaveLength(1);
    expect(infra.stripe.callsOf('refund')[0]).toMatchObject({
      idempotencyKey: `refund:${row.id}`,
      params: { payment_intent: row.intent_id },
    });
    expect(await outboxCount('payment.succeeded', bookingId)).toBe(1);
    expect(await outboxCount('payment.refunded', bookingId)).toBe(1);
  });

  test('a failed refund answers 500 and rolls back the dedup row', async () => {
    const { bookingId, row } = await hold();
    infra.stripe.failNext('cancel', { status: 402, code: 'payment_intent_unexpected_state' });
    await publishEvent(infra, ended('booking.expired', bookingId));
    await waitFor(async () => (await payment(bookingId))?.booking_ended === true);

    const { body, signature } = signWebhook(
      intentEvent('payment_intent.succeeded', row.intent_id!),
    );
    const send = () =>
      request(app.url)
        .post('/payments/webhooks/stripe')
        .set('content-type', 'application/json')
        .set('stripe-signature', signature)
        .send(body);
    infra.stripe.failNext('refund', { status: 500 });
    await send().expect(500);
    expect(await count('SELECT count(*)::int AS n FROM stripe_events')).toBe(0);
    expect((await payment(bookingId))?.status).toBe('pending');
    await send().expect(200);
    expect((await payment(bookingId))?.status).toBe('refunded');
    expect(await outboxCount('payment.refunded', bookingId)).toBe(1);
  });

  test('client cancels a confirmed booking: full refund, one payment.refunded', async () => {
    const { bookingId, row } = await hold();
    await webhook('payment_intent.succeeded', row.intent_id!).expect(200);
    await publishEvent(infra, ended('booking.cancelled', bookingId));
    await waitFor(async () => (await payment(bookingId))?.status === 'refunded');
    expect(infra.stripe.callsOf('refund')).toHaveLength(1);
    expect(await outboxCount('payment.refunded', bookingId)).toBe(1);
  });

  test('cancelled by the venue with a reason: one full refund', async () => {
    const { bookingId, row } = await hold();
    await webhook('payment_intent.succeeded', row.intent_id!).expect(200);
    const data = { ...period(bookingId), cancelledBy: 'owner' as const, reason: 'Court flooded' };
    await publishEvent(infra, newEvent('booking.cancelled', 1, data));
    await waitFor(async () => (await payment(bookingId))?.status === 'refunded');
    expect(infra.stripe.callsOf('refund')).toHaveLength(1);
    expect(await outboxCount('payment.refunded', bookingId)).toBe(1);
  });

  test('refund already done: a repeated end asks Stripe for nothing', async () => {
    const { bookingId, row } = await hold();
    await webhook('payment_intent.succeeded', row.intent_id!).expect(200);
    await publishEvent(infra, ended('booking.cancelled', bookingId));
    await waitFor(async () => (await payment(bookingId))?.status === 'refunded');
    const before = await count('SELECT count(*)::int AS n FROM inbox');
    await publishEvent(infra, ended('booking.cancelled', bookingId));
    await processed(before + 1);
    expect(infra.stripe.callsOf('refund')).toHaveLength(1);
    expect(await outboxCount('payment.refunded', bookingId)).toBe(1);
  });
});
