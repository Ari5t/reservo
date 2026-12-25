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
  private readonly owners = new Map<string, { ownerId: string; venue: object }>();
  private ownerOverride: StubAnswer | undefined;
  private readonly server: Server = createServer((req, res) => {
    this.requests.push(req.url ?? '');
    const answer = /^\/owner\/venues(\/|$)/.test(req.url ?? '')
      ? this.ownerAnswer(req)
      : this.answer(req);
    if (answer.hang) return;
    const reply = () => {
      res.writeHead(answer.status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(answer.body ?? {}));
    };
    // A delay makes concurrent callers resume together, as under real load.
    if (this.delayMs > 0) setTimeout(reply, this.delayMs);
    else reply();
  });
  /** Wait this long before answering an availability call. */
  delayMs = 0;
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

  /** Venue `venueId` belongs to the user `ownerId`; any other caller gets 404, as Catalog does. */
  own(venueId: string, ownerId: string, name = 'Venue', extra: object = {}): void {
    this.owners.set(venueId, { ownerId, venue: { id: venueId, name, ...extra } });
  }

  /** Answer every owner-venue call with this, whoever asks. Pass nothing to go back to `own`. */
  respondOwner(answer?: StubAnswer): void {
    this.ownerOverride = answer;
  }

  /** Forget owners and overrides. */
  resetOwners(): void {
    this.owners.clear();
    this.ownerOverride = undefined;
  }

  private ownerAnswer(req: IncomingMessage): StubAnswer {
    if (this.ownerOverride) return this.ownerOverride;
    const venueId = req.url?.split('/')[3];
    const token = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
    // The stub trusts the token: it only reads `sub`, the way Catalog's guard would after verifying.
    const sub = (() => {
      try {
        return JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()).sub;
      } catch {
        return undefined;
      }
    })();
    if (!venueId) {
      const items = [...this.owners.values()].filter((o) => o.ownerId === sub).map((o) => o.venue);
      return { status: 200, body: { items } };
    }
    return sub && this.owners.get(venueId)?.ownerId === sub
      ? { status: 200, body: { id: venueId } }
      : { status: 404 };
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
