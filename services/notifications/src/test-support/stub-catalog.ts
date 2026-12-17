import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface StubAnswer {
  status: number;
  body?: unknown;
}

/** A stand-in for Catalog's public venue API: one programmable answer for every venue. */
export class StubCatalog {
  /** Every request path seen, newest last. */
  readonly requests: string[] = [];
  private answer: StubAnswer = { status: 404 };
  private readonly server: Server = createServer((req, res) => {
    this.requests.push(req.url ?? '');
    res.writeHead(this.answer.status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(this.answer.body ?? {}));
  });
  url = '';

  async start(): Promise<this> {
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    return this;
  }

  /** Answer every venue call with this venue. */
  venue(name: string, timeZone: string): void {
    this.answer = { status: 200, body: { name, timeZone } };
  }

  respond(answer: StubAnswer): void {
    this.answer = answer;
  }

  stop(): Promise<void> {
    this.server.closeAllConnections();
    return new Promise((resolve) => this.server.close(() => resolve()));
  }
}
