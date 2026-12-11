import type { PaymentStatus } from '@reservo/contracts';

/** What happened to a payment. */
export type Input =
  { kind: 'booking-ended' } | { kind: 'intent-succeeded' } | { kind: 'intent-failed' };

export interface State {
  status: PaymentStatus;
  bookingEnded: boolean;
}

/** The new state, the events to record in order, and the Stripe call to make first, if any. */
export interface Plan extends State {
  events: ('succeeded' | 'failed' | 'refunded')[];
  call?: 'cancel' | 'refund';
}

/**
 * The saga's one state function (design D5). Status moves only
 * `pending -> succeeded | failed | cancelled` and `succeeded -> refunded`;
 * `bookingEnded` is set by an ended booking and never cleared. Whatever arrives first,
 * a charge for an ended booking ends refunded.
 */
export function decide(row: State, input: Input): Plan {
  const { status } = row;
  switch (input.kind) {
    case 'booking-ended':
      if (status === 'pending') {
        return { status: 'cancelled', bookingEnded: true, events: [], call: 'cancel' };
      }
      if (status === 'succeeded') {
        return { status: 'refunded', bookingEnded: true, events: ['refunded'], call: 'refund' };
      }
      return { ...row, bookingEnded: true, events: [] };
    case 'intent-succeeded':
      if (status !== 'pending') return { ...row, events: [] };
      return row.bookingEnded
        ? {
            status: 'refunded',
            bookingEnded: true,
            events: ['succeeded', 'refunded'],
            call: 'refund',
          }
        : { status: 'succeeded', bookingEnded: false, events: ['succeeded'] };
    case 'intent-failed':
      return status === 'pending'
        ? { status: 'failed', bookingEnded: row.bookingEnded, events: ['failed'] }
        : { ...row, events: [] };
  }
}

/** Stripe refused the cancel because the Intent was already charged: the webhook will refund. */
export const cancelRejected = (plan: Plan): Plan => ({
  status: 'pending',
  bookingEnded: plan.bookingEnded,
  events: [],
});
