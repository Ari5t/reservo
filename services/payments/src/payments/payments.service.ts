import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  type BookingCancelledV1,
  type BookingExpiredV1,
  type BookingHeldV1,
  type KnownEvent,
  type PaymentJson,
  type PaymentStatsJson,
  type StatsQuery,
} from '@reservo/contracts';
import { newEvent, type PgExecutor, recordEvent } from '@reservo/messaging';
import { and, asc, eq, gte, inArray, sql } from 'drizzle-orm';
import type Stripe from 'stripe';
import { ProblemException } from '../common/problem.js';
import { DB, type Database } from '../db/database.module.js';
import { type PaymentRow, payments, stripeEvents } from '../db/schema.js';
import { cancelIntent, createIntent, refundIntent } from '../stripe/calls.js';
import { isUnexpectedState } from '../stripe/stripe.js';
import { CLOCK, type Clock, CONFIG, STRIPE } from '../tokens.js';
import type { PaymentsConfig } from '../config.js';
import { cancelRejected, decide, type Input } from './settle.js';

/** Stripe event types the webhook acts on. */
const HANDLED = ['payment_intent.succeeded', 'payment_intent.payment_failed'];

const must = <T>(value: T | null, what: string): T => {
  if (value === null) throw new Error(`payment has no ${what}`);
  return value;
};

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(STRIPE) private readonly stripe: Stripe,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(CONFIG) private readonly config: PaymentsConfig,
  ) {}

  /** The caller's payment for a booking; `clientSecret` only while it is pending. */
  async get(userId: string, bookingId: string): Promise<PaymentJson> {
    const [row] = await this.db
      .select()
      .from(payments)
      .where(and(eq(payments.bookingId, bookingId), eq(payments.userId, userId)));
    if (!row) throw new NotFoundException();
    return {
      id: row.id,
      bookingId: row.bookingId,
      status: row.status,
      amount: must(row.amount, 'amount'),
      currency: must(row.currency, 'currency'),
      ...(row.status === 'pending' && row.clientSecret ? { clientSecret: row.clientSecret } : {}),
    };
  }

  /** Money of the payments created in the period, per currency; only charged ones count. */
  async stats({ days }: StatsQuery): Promise<PaymentStatsJson> {
    const since = new Date(this.clock().getTime() - days * 86_400_000);
    // shortcut: scans the whole table, add an index on created_at when this page gets slow.
    const rows = await this.db
      .select({
        currency: payments.currency,
        paid: sql`sum(${payments.amount})`.mapWith(Number),
        refunded:
          sql`coalesce(sum(${payments.amount}) filter (where ${eq(payments.status, 'refunded')}), 0)`.mapWith(
            Number,
          ),
      })
      .from(payments)
      .where(
        and(inArray(payments.status, ['succeeded', 'refunded']), gte(payments.createdAt, since)),
      )
      .groupBy(payments.currency)
      .orderBy(asc(payments.currency));
    return { currencies: rows.map((r) => ({ ...r, currency: must(r.currency, 'currency') })) };
  }

  /** Inbox handler for the booking events Payments consumes. */
  async onBookingEvent(tx: PgExecutor, event: KnownEvent): Promise<void> {
    if (event.type === 'booking.held') await this.onHeld(tx, event);
    else if (event.type === 'booking.expired' || event.type === 'booking.cancelled') {
      await this.onBookingEnded(tx, event);
    }
  }

  /** Creates the pending payment and its Intent; a failure rolls the transaction back for a retry. */
  private async onHeld(tx: PgExecutor, event: BookingHeldV1): Promise<void> {
    const d = event.data;
    const now = this.clock();
    const [row] = await tx
      .insert(payments)
      .values({
        bookingId: d.bookingId,
        userId: d.userId,
        amount: d.price,
        currency: d.currency,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: payments.bookingId })
      .returning();
    // A row already exists: a redelivery, or the booking ended first.
    if (!row) return;
    // The key makes a retry after a failed commit get the same Intent back.
    const intent = await createIntent(this.stripe, {
      bookingId: d.bookingId,
      paymentId: row.id,
      amount: d.price,
      currency: d.currency,
    });
    await tx
      .update(payments)
      .set({ intentId: intent.id, clientSecret: intent.client_secret, updatedAt: now })
      .where(eq(payments.id, row.id));
  }

  private async onBookingEnded(
    tx: PgExecutor,
    event: BookingExpiredV1 | BookingCancelledV1,
  ): Promise<void> {
    const bookingId = event.data.bookingId;
    const now = this.clock();
    // Ended before `booking.held`: leave a row that makes that event a no-op.
    const [left] = await tx
      .insert(payments)
      .values({
        bookingId,
        status: 'cancelled',
        bookingEnded: true,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: payments.bookingId })
      .returning({ id: payments.id });
    if (left) return;
    const [row] = await tx
      .select()
      .from(payments)
      .where(eq(payments.bookingId, bookingId))
      .for('update');
    if (row) await this.settle(tx, row, { kind: 'booking-ended' });
  }

  /**
   * Verifies and applies one Stripe webhook. A bad signature is 400; any other failure throws
   * and rolls back, including the dedup row, so Stripe redelivers.
   */
  async handleWebhook(rawBody: Buffer | undefined, signature: string | undefined): Promise<void> {
    let event: Stripe.Event;
    try {
      if (!rawBody || !signature) throw new Error('missing body or signature');
      event = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        this.config.STRIPE_WEBHOOK_SECRET,
      );
    } catch {
      throw new ProblemException(400, 'invalid-signature', 'The Stripe signature is not valid.');
    }
    await this.db.transaction(async (tx) => {
      const fresh = await tx
        .insert(stripeEvents)
        .values({ eventId: event.id, type: event.type, processedAt: this.clock() })
        .onConflictDoNothing()
        .returning({ eventId: stripeEvents.eventId });
      if (fresh.length === 0 || !HANDLED.includes(event.type)) return;
      const intent = event.data.object as Stripe.PaymentIntent;
      const [row] = await tx
        .select()
        .from(payments)
        .where(eq(payments.intentId, intent.id))
        .for('update');
      if (!row) {
        this.logger.warn({ msg: 'webhook for an unknown Intent', stripeEventId: event.id });
        return;
      }
      const input: Input =
        event.type === 'payment_intent.succeeded'
          ? { kind: 'intent-succeeded' }
          : { kind: 'intent-failed' };
      const reason = intent.last_payment_error?.code ?? intent.last_payment_error?.message;
      await this.settle(tx, row, input, (reason ?? 'payment_failed').slice(0, 200));
    });
  }

  /** Runs the Stripe call the plan asks for, stores the new state and records the events. */
  private async settle(tx: PgExecutor, row: PaymentRow, input: Input, reason = ''): Promise<void> {
    let plan = decide(row, input);
    if (plan.call === 'cancel') {
      if (row.intentId) {
        try {
          await cancelIntent(this.stripe, row.intentId, row.id);
        } catch (error) {
          if (!isUnexpectedState(error)) throw error;
          plan = cancelRejected(plan);
        }
      }
    } else if (plan.call === 'refund') {
      await refundIntent(this.stripe, must(row.intentId, 'Intent'), row.id);
    }
    if (plan.status !== row.status || plan.bookingEnded !== row.bookingEnded) {
      await tx
        .update(payments)
        .set({
          status: plan.status,
          bookingEnded: plan.bookingEnded,
          // The secret only matters while the client can still pay.
          ...(plan.status === 'pending' ? {} : { clientSecret: null }),
          updatedAt: this.clock(),
        })
        .where(eq(payments.id, row.id));
    }
    const ids = { paymentId: row.id, bookingId: row.bookingId };
    for (const kind of plan.events) {
      if (kind === 'failed') {
        await recordEvent(tx, newEvent('payment.failed', 1, { ...ids, reason }));
      } else {
        const money = {
          amount: must(row.amount, 'amount'),
          currency: must(row.currency, 'currency'),
        };
        await recordEvent(tx, newEvent(`payment.${kind}`, 1, { ...ids, ...money }));
      }
    }
  }
}
