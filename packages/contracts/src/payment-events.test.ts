import { randomUUID } from 'node:crypto';
import {
  paymentFailedV1,
  paymentJson,
  paymentQuery,
  paymentRefundedV1,
  paymentSucceededV1,
  parseEvent,
} from './index.js';

const envelope = (type: string, data: Record<string, unknown>) => ({
  eventId: randomUUID(),
  type,
  version: 1,
  occurredAt: new Date().toISOString(),
  data,
});
const ids = () => ({ paymentId: randomUUID(), bookingId: randomUUID() });
const paths = (r: { error?: { issues: { path: PropertyKey[] }[] } }) =>
  r.error?.issues.map((i) => i.path.join('.')) ?? [];

describe('payment events v1', () => {
  const succeeded = (extra: Record<string, unknown> = {}) =>
    envelope('payment.succeeded', { ...ids(), amount: 2400, currency: 'EUR', ...extra });

  test('succeeded event parses, also through the registry', () => {
    expect(paymentSucceededV1.safeParse(succeeded()).success).toBe(true);
    expect(parseEvent(succeeded()).type).toBe('payment.succeeded');
  });

  test('failed event without reason fails naming it', () => {
    expect(paths(paymentFailedV1.safeParse(envelope('payment.failed', ids())))).toContain(
      'data.reason',
    );
  });

  test('failed reason of 201 characters fails, 200 parses', () => {
    const failed = (reason: string) => envelope('payment.failed', { ...ids(), reason });
    expect(paymentFailedV1.safeParse(failed('x'.repeat(200))).success).toBe(true);
    expect(paths(paymentFailedV1.safeParse(failed('x'.repeat(201))))).toContain('data.reason');
  });

  test('refund with a fractional amount fails naming amount', () => {
    const event = envelope('payment.refunded', { ...ids(), amount: 24.5, currency: 'EUR' });
    expect(paths(paymentRefundedV1.safeParse(event))).toContain('data.amount');
  });

  test('lowercase currency fails', () => {
    expect(paths(paymentSucceededV1.safeParse(succeeded({ currency: 'eur' })))).toContain(
      'data.currency',
    );
  });

  test('an extra payload field fails', () => {
    expect(paymentSucceededV1.safeParse(succeeded({ card: '4242' })).success).toBe(false);
  });
});

describe('payment API', () => {
  const json = () => ({
    id: randomUUID(),
    bookingId: randomUUID(),
    status: 'pending',
    amount: 2400,
    currency: 'EUR',
  });

  test('a valid query parses', () => {
    expect(paymentQuery.safeParse({ bookingId: randomUUID() }).success).toBe(true);
  });

  test.each([{}, { bookingId: 'nope' }])('query %j fails naming bookingId', (query) => {
    expect(paths(paymentQuery.safeParse(query))).toContain('bookingId');
  });

  test('response parses with and without clientSecret', () => {
    expect(paymentJson.safeParse(json()).success).toBe(true);
    expect(paymentJson.safeParse({ ...json(), clientSecret: 'pi_1_secret_x' }).success).toBe(true);
  });
});
