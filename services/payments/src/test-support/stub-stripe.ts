import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export type StripeOp = 'create' | 'cancel' | 'refund';

export interface StubCall {
  op: StripeOp;
  path: string;
  idempotencyKey: string | undefined;
  /** The form-decoded request body. */
  params: Record<string, string>;
  /** The Intent the call named or created. */
  intentId?: string;
}

export interface StubFailure {
  status: number;
  /** Stripe's error code, for example `payment_intent_unexpected_state`. */
  code?: string;
}

/**
 * A stand-in for the part of Stripe's API Payments uses: create and cancel Payment Intents and
 * refund them. Keeps Intents in memory, replays answers for a repeated `Idempotency-Key`,
 * logs every call, and fails the next call of an operation on demand.
 */
export class StubStripe {
  readonly calls: StubCall[] = [];
  readonly intents = new Map<string, Record<string, unknown>>();
  private readonly replays = new Map<string, unknown>();
  private readonly failures = new Map<StripeOp, StubFailure[]>();
  private sequence = 0;
  private readonly server: Server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
    req.on('end', () => {
      const [status, body] = this.handle(req.method ?? '', req.url ?? '', req.headers, raw);
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    });
  });
  url = '';

  async start(): Promise<this> {
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    return this;
  }

  stop(): Promise<void> {
    this.server.closeAllConnections();
    return new Promise((resolve) => this.server.close(() => resolve()));
  }

  /** The next call of `op` fails once with this answer. */
  failNext(op: StripeOp, failure: StubFailure): void {
    this.failures.set(op, [...(this.failures.get(op) ?? []), failure]);
  }

  callsOf(op: StripeOp): StubCall[] {
    return this.calls.filter((call) => call.op === op);
  }

  reset(): void {
    this.calls.length = 0;
    this.intents.clear();
    this.replays.clear();
    this.failures.clear();
  }

  private handle(
    method: string,
    url: string,
    headers: Record<string, string | string[] | undefined>,
    raw: string,
  ): [number, unknown] {
    const path = url.split('?')[0] ?? '';
    const params = Object.fromEntries(new URLSearchParams(raw));
    const key = headers['idempotency-key'] as string | undefined;
    const cancel = /^\/v1\/payment_intents\/([^/]+)\/cancel$/.exec(path);
    let op: StripeOp;
    if (method === 'POST' && path === '/v1/payment_intents') op = 'create';
    else if (method === 'POST' && cancel) op = 'cancel';
    else if (method === 'POST' && path === '/v1/refunds') op = 'refund';
    else return [404, stripeError('resource_missing', `no route ${method} ${path}`)];

    const call: StubCall = { op, path, idempotencyKey: key, params };
    this.calls.push(call);
    const failure = this.failures.get(op)?.shift();
    if (failure) {
      call.intentId = cancel?.[1] ?? params.payment_intent;
      return [failure.status, stripeError(failure.code, 'stubbed failure')];
    }
    if (key && this.replays.has(`${op}:${key}`)) {
      return [200, this.replays.get(`${op}:${key}`)];
    }
    let answer: unknown;
    if (op === 'create') {
      const id = `pi_stub_${(this.sequence += 1)}`;
      const intent = {
        id,
        object: 'payment_intent',
        amount: Number(params.amount),
        currency: params.currency,
        status: 'requires_payment_method',
        client_secret: `${id}_secret_${randomUUID().slice(0, 8)}`,
        metadata: {
          bookingId: params['metadata[bookingId]'],
          paymentId: params['metadata[paymentId]'],
        },
      };
      this.intents.set(id, intent);
      call.intentId = id;
      answer = intent;
    } else if (op === 'cancel') {
      const intent = this.intents.get(cancel![1]!) ?? { id: cancel![1], object: 'payment_intent' };
      call.intentId = cancel![1];
      answer = { ...intent, status: 'canceled' };
    } else {
      call.intentId = params.payment_intent;
      answer = {
        id: `re_stub_${(this.sequence += 1)}`,
        object: 'refund',
        payment_intent: params.payment_intent,
        status: 'succeeded',
      };
    }
    if (key) this.replays.set(`${op}:${key}`, answer);
    return [200, answer];
  }
}

const stripeError = (code: string | undefined, message: string) => ({
  error: { type: code ? 'invalid_request_error' : 'api_error', ...(code && { code }), message },
});
