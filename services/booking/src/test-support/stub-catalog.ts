import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { AvailabilityJson } from '@reservo/contracts';

export interface StubAnswer {
  status: number;
  body?: unknown;
  /** Never answer: the request hangs until the caller gives up. */
  hang?: boolean;
}
export type StubSlot = AvailabilityJson['slots'][number];

/** A stand-in for Catalog's public availability API with programmable answers. */
export class StubCatalog {
  /** Every request path and query seen, newest last. */
  readonly requests: string[] = [];
  private answer: (req: IncomingMessage) => StubAnswer = () => ({ status: 200, body: slots([]) });
  private readonly server: Server = createServer((req, res) => {
    this.requests.push(req.url ?? '');
    const answer = this.answer(req);
    if (answer.hang) return;
    res.writeHead(answer.status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(answer.body ?? {}));
  });
  url = '';

  async start(): Promise<this> {
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    return this;
  }

  /** Answer every availability call with these slots (and the given currency). */
  offer(offered: StubSlot[], currency = 'EUR'): void {
    this.answer = () => ({ status: 200, body: slots(offered, currency) });
  }

  respond(answer: StubAnswer): void {
    this.answer = () => answer;
  }

  stop(): Promise<void> {
    this.server.closeAllConnections();
    return new Promise((resolve) => this.server.close(() => resolve()));
  }
}

function slots(offered: StubSlot[], currency = 'EUR'): AvailabilityJson {
  return {
    venueId: '00000000-0000-4000-8000-000000000000',
    serviceId: '00000000-0000-4000-8000-000000000001',
    timeZone: 'UTC',
    currency,
    slots: offered,
  };
}
