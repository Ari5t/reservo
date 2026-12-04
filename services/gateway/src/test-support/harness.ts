import 'reflect-metadata';
import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { Writable } from 'node:stream';
import type { INestApplication } from '@nestjs/common';
import { GenericContainer, type StartedTestContainer } from 'testcontainers';
import { createGateway } from '../bootstrap.js';
import type { GatewayConfig } from '../config.js';
import type { Route } from '../routes.js';
import { keyPair, testConfig } from './keys.js';

/** Same image as infra/docker-compose.yml. */
const REDIS_IMAGE = 'redis:8.8.4-alpine';

export interface TestRedis {
  url: string;
  container: StartedTestContainer;
  /** Runs a redis-cli command inside the container, e.g. `KEYS idem:*`. */
  cli(...args: string[]): Promise<string>;
  stop(): Promise<void>;
}

export async function startRedis(): Promise<TestRedis> {
  const container = await new GenericContainer(REDIS_IMAGE).withExposedPorts(6379).start();
  return {
    url: `redis://${container.getHost()}:${container.getMappedPort(6379)}`,
    container,
    async cli(...args) {
      return (await container.exec(['redis-cli', ...args])).output.trim();
    },
    stop: async () => {
      await container.stop();
    },
  };
}

export interface ReceivedRequest {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
}

export type StubHandler = (req: ReceivedRequest, res: ServerResponse) => void | Promise<void>;

/** A fake upstream that records every request; the default handler echoes it as JSON. */
export interface StubUpstream {
  url: string;
  received: ReceivedRequest[];
  handle(handler: StubHandler): void;
  close(): Promise<void>;
}

const echo: StubHandler = (req, res) => {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ method: req.method, url: req.url, body: req.body }));
};

export async function startStub(): Promise<StubUpstream> {
  const received: ReceivedRequest[] = [];
  let handler = echo;
  const server: Server = createServer((incoming: IncomingMessage, res) => {
    const chunks: Buffer[] = [];
    incoming.on('data', (chunk: Buffer) => chunks.push(chunk));
    incoming.on('end', () => {
      const req = {
        method: incoming.method ?? '',
        url: incoming.url ?? '',
        headers: incoming.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      };
      received.push(req);
      void handler(req, res);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    received,
    handle: (next) => (handler = next),
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

/** Collects everything the app logs, for assertions. */
export class LogCapture extends Writable {
  readonly lines: string[] = [];
  override _write(chunk: Buffer, _encoding: string, done: () => void): void {
    this.lines.push(chunk.toString());
    done();
  }
  get text(): string {
    return this.lines.join('');
  }
}

export interface RunningGateway {
  app: INestApplication;
  url: string;
  config: GatewayConfig;
  /** Signs tokens the gateway accepts. */
  privateKey: string;
  logs: LogCapture;
  close(): Promise<void>;
}

/**
 * Boots the real gateway on a random port. Pass `keys` to share keys with a real Auth.
 * nestjs-pino keeps one process-wide logger: in a test file that starts several apps, logs
 * from outside the request middleware land in the first app's capture. Assert on logs only in
 * files that start one gateway.
 */
export async function startGateway(
  options: {
    env?: Record<string, string | number>;
    routes?: readonly Route[];
    keys?: { privateKey: string; publicKey: string };
  } = {},
): Promise<RunningGateway> {
  const keys = options.keys ?? keyPair();
  const config = testConfig({
    AUTH_JWT_PUBLIC_KEY: keys.publicKey,
    LOG_LEVEL: 'debug',
    ...options.env,
  });
  const logs = new LogCapture();
  const app = await createGateway({ config, routes: options.routes, logStream: logs });
  await app.listen(0, '127.0.0.1');
  return {
    app,
    url: await app.getUrl(),
    config,
    privateKey: keys.privateKey,
    logs,
    close: () => app.close(),
  };
}
