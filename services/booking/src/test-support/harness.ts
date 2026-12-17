import 'reflect-metadata';
import { Writable } from 'node:stream';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RabbitMQContainer, type StartedRabbitMQContainer } from '@testcontainers/rabbitmq';
import type { KnownEvent, UserRole } from '@reservo/contracts';
import { EVENTS_EXCHANGE } from '@reservo/messaging';
import amqp from 'amqplib';
import { Logger } from 'nestjs-pino';
import pg from 'pg';
import { AppModule } from '../app.module.js';
import type { BookingConfig } from '../config.js';
import { runMigrations } from '../db/migrate.js';
import type { Clock } from '../tokens.js';
import { type KeyPair, keyPair, signToken, testConfig } from './config.js';
import { StubCatalog } from './stub-catalog.js';

/** Same images as infra/docker-compose.yml. */
const POSTGRES_IMAGE = 'pgvector/pgvector:0.8.7-pg16';
const RABBITMQ_IMAGE = 'rabbitmq:4.4.1-management-alpine';
const BOOKING_DB_PASSWORD = 'test-booking-password';

export interface Infra {
  postgres: StartedPostgreSqlContainer;
  rabbit: StartedRabbitMQContainer;
  /** Superuser pool on the booking database, for assertions on raw tables. */
  admin: pg.Pool;
  /** Connection string for the `booking` role, like the service uses. */
  bookingDatabaseUrl: string;
  /** Auth's key pair: tests sign tokens with the private key. */
  keys: KeyPair;
  catalog: StubCatalog;
  stop(): Promise<void>;
}

/**
 * Starts Postgres and RabbitMQ and a stub Catalog, creates the `booking` role and database
 * the way infra/postgres/init does, and applies the committed migrations as that role.
 */
export async function startInfra(): Promise<Infra> {
  const [postgres, rabbit, catalog] = await Promise.all([
    new PostgreSqlContainer(POSTGRES_IMAGE).start(),
    new RabbitMQContainer(RABBITMQ_IMAGE).start(),
    new StubCatalog().start(),
  ]);
  const superuser = new pg.Pool({ connectionString: postgres.getConnectionUri() });
  await superuser.query(`CREATE ROLE booking LOGIN PASSWORD '${BOOKING_DB_PASSWORD}'`);
  await superuser.query('CREATE DATABASE booking OWNER booking');
  await superuser.query('REVOKE CONNECT ON DATABASE booking FROM PUBLIC');
  await superuser.end();

  const host = `${postgres.getHost()}:${postgres.getPort()}`;
  const bookingDatabaseUrl = `postgres://booking:${BOOKING_DB_PASSWORD}@${host}/booking`;
  await runMigrations(bookingDatabaseUrl);
  const admin = new pg.Pool({
    connectionString: `postgres://${postgres.getUsername()}:${postgres.getPassword()}@${host}/booking`,
  });
  return {
    postgres,
    rabbit,
    admin,
    bookingDatabaseUrl,
    keys: keyPair(),
    catalog,
    async stop() {
      await admin.end();
      // allSettled: a test may have stopped a container already.
      await Promise.allSettled([postgres.stop(), rabbit.stop(), catalog.stop()]);
    },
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

/** A clock tests can move: `clock.set(...)` or `clock.advance(ms)`. */
export function movableClock(start: Date | string) {
  let now = new Date(start);
  const clock = (() => new Date(now)) as Clock & {
    set(to: Date | string): void;
    advance(ms: number): void;
  };
  clock.set = (to) => {
    now = new Date(to);
  };
  clock.advance = (ms) => {
    now = new Date(now.getTime() + ms);
  };
  return clock;
}

export interface RunningApp {
  app: INestApplication;
  url: string;
  config: BookingConfig;
  logs: LogCapture;
  /** A signed access token for a user, client by default. */
  token(sub: string, role?: UserRole): Promise<string>;
  close(): Promise<void>;
}

/** Boots the real app against the test infra on a random port. */
export async function startApp(
  infra: Infra,
  options: { env?: Record<string, string>; background?: boolean; clock?: Clock } = {},
): Promise<RunningApp> {
  const config = testConfig(infra.keys.publicKey, {
    BOOKING_DATABASE_URL: infra.bookingDatabaseUrl,
    RABBITMQ_URL: infra.rabbit.getAmqpUrl(),
    CATALOG_URL: infra.catalog.url,
    LOG_LEVEL: 'debug',
    ...options.env,
  });
  const logs = new LogCapture();
  const app = await NestFactory.create(
    AppModule.forRoot({
      config,
      logStream: logs,
      background: options.background ?? false,
      clock: options.clock,
    }),
    { bufferLogs: true },
  );
  app.useLogger(app.get(Logger));
  await app.listen(0, '127.0.0.1');
  return {
    app,
    url: await app.getUrl(),
    config,
    logs,
    token: (sub, role = 'client') => signToken(infra.keys.privateKey, { sub, role }),
    close: () => app.close(),
  };
}

/** Empties all booking tables between tests. */
export async function resetDb(infra: Infra): Promise<void> {
  await infra.admin.query('TRUNCATE bookings, outbox, inbox CASCADE');
  infra.catalog.offer([]);
  infra.catalog.delayMs = 0;
  infra.catalog.resetOwners();
}

/** Publishes an event to the events exchange as another service's relay would. */
export async function publishEvent(infra: Infra, event: KnownEvent): Promise<void> {
  const connection = await amqp.connect(infra.rabbit.getAmqpUrl());
  try {
    const channel = await connection.createConfirmChannel();
    await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
    channel.publish(EVENTS_EXCHANGE, event.type, Buffer.from(JSON.stringify(event)), {
      messageId: event.eventId,
      contentType: 'application/json',
      persistent: true,
    });
    await channel.waitForConfirms();
  } finally {
    await connection.close();
  }
}
