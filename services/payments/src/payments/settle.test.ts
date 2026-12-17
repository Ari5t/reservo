import { cancelRejected, decide, type Input, type State } from './settle.js';

const row = (status: State['status'], bookingEnded = false): State => ({ status, bookingEnded });
const ended: Input = { kind: 'booking-ended' };
const paid: Input = { kind: 'intent-succeeded' };
const declined: Input = { kind: 'intent-failed' };

describe('booking ended', () => {
  test('pending: cancel the Intent', () => {
    expect(decide(row('pending'), ended)).toEqual({
      status: 'cancelled',
      bookingEnded: true,
      events: [],
      call: 'cancel',
    });
  });

  test('succeeded: refund in full', () => {
    expect(decide(row('succeeded'), ended)).toEqual({
      status: 'refunded',
      bookingEnded: true,
      events: ['refunded'],
      call: 'refund',
    });
  });

  test.each(['failed', 'cancelled', 'refunded'] as const)('%s: only remember it', (status) => {
    expect(decide(row(status), ended)).toEqual({ status, bookingEnded: true, events: [] });
  });

  test('cancel rejected as already charged leaves it pending for the webhook', () => {
    const plan = cancelRejected(decide(row('pending'), ended));
    expect(plan).toEqual({ status: 'pending', bookingEnded: true, events: [] });
    // The webhook that follows refunds.
    expect(decide(row(plan.status, plan.bookingEnded), paid)).toMatchObject({
      status: 'refunded',
      events: ['succeeded', 'refunded'],
      call: 'refund',
    });
  });
});

describe('Intent succeeded', () => {
  test('pending, booking alive: succeeded', () => {
    expect(decide(row('pending'), paid)).toEqual({
      status: 'succeeded',
      bookingEnded: false,
      events: ['succeeded'],
    });
  });

  test('pending, booking ended: succeeded then refunded', () => {
    expect(decide(row('pending', true), paid)).toEqual({
      status: 'refunded',
      bookingEnded: true,
      events: ['succeeded', 'refunded'],
      call: 'refund',
    });
  });

  test.each(['succeeded', 'failed', 'cancelled', 'refunded'] as const)('%s: nothing', (status) => {
    expect(decide(row(status), paid)).toEqual({ status, bookingEnded: false, events: [] });
  });
});

describe('Intent failed', () => {
  test('pending: failed', () => {
    expect(decide(row('pending'), declined)).toEqual({
      status: 'failed',
      bookingEnded: false,
      events: ['failed'],
    });
  });

  test.each(['succeeded', 'failed', 'cancelled', 'refunded'] as const)('%s: nothing', (status) => {
    expect(decide(row(status), declined)).toEqual({ status, bookingEnded: false, events: [] });
  });
});
