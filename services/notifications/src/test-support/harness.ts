import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Writable } from 'node:stream';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RabbitMQContainer, type StartedRabbitMQContainer } from '@testcontainers/rabbitmq';
import type { KnownEvent } from '@reservo/contracts';
import { EVENTS_EXCHANGE } from '@reservo/messaging';
import amqp from 'amqplib';
import { Logger } from 'nestjs-pino';
import pg from 'pg';
import { AppModule } from '../app.module.js';
import type { NotificationsConfig } from '../config.js';
import { runMigrations } from '../db/migrate.js';
import { testConfig } from './config.js';
import { StubCatalog } from './stub-catalog.js';
import { waitFor } from './wait.js';

/** Same images as infra/docker-compose.yml. */
const POSTGRES_IMAGE = 'pgvector/pgvector:0.8.7-pg16';
const RABBITMQ_IMAGE = 'rabbitmq:4.4.1-management-alpine';
const DB_PASSWORD = 'test-notifications-password';

export interface Infra {
  postgres: StartedPostgreSqlContainer;
  rabbit: StartedRabbitMQContainer;
  /** Superuser pool on the notifications database, for assertions on raw tables. */
  admin: pg.Pool;
  /** Connection string for the `notifications` role, like the service uses. */
  databaseUrl: string;
  catalog: StubCatalog;
  stop(): Promise<void>;
}

/**
 * Starts Postgres, RabbitMQ and a stub Catalog, creates the `notifications` role and database
 * the way infra/postgres/init does, and applies the committed migrations as that role.
 */
export async function startInfra(): Promise<Infra> {
  const [postgres, rabbit, catalog] = await Promise.all([
    new PostgreSqlContainer(POSTGRES_IMAGE).start(),
    new RabbitMQContainer(RABBITMQ_IMAGE).start(),
    new StubCatalog().start(),
  ]);
  const superuser = new pg.Pool({ connectionString: postgres.getConnectionUri() });
  await superuser.query(`CREATE ROLE notifications LOGIN PASSWORD '${DB_PASSWORD}'`);
  await superuser.query('CREATE DATABASE notifications OWNER notifications');
  await superuser.query('REVOKE CONNECT ON DATABASE notifications FROM PUBLIC');
  await superuser.end();

  const host = `${postgres.getHost()}:${postgres.getPort()}`;
  const databaseUrl = `postgres://notifications:${DB_PASSWORD}@${host}/notifications`;
  await runMigrations(databaseUrl);
  const admin = new pg.Pool({
    connectionString: `postgres://${postgres.getUsername()}:${postgres.getPassword()}@${host}/notifications`,
  });
  return {
    postgres,
    rabbit,
    admin,
    databaseUrl,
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
  /** Parsed log lines whose `msg` equals `msg`. */
  where(msg: string): Record<string, unknown>[] {
    return this.lines
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .filter((entry) => entry.msg === msg);
  }
}

export interface RunningApp {
  app: INestApplicationContext;
  config: NotificationsConfig;
  logs: LogCapture;
  close(): Promise<void>;
}

/** Boots the real app (consumer included) against the test infra. */
export async function startApp(
  infra: Infra,
  options: { env?: Record<string, string>; background?: boolean } = {},
): Promise<RunningApp> {
  const config = testConfig({
    NOTIFICATIONS_DATABASE_URL: infra.databaseUrl,
    RABBITMQ_URL: infra.rabbit.getAmqpUrl(),
    CATALOG_URL: infra.catalog.url,
    LOG_LEVEL: 'debug',
    ...options.env,
  });
  const logs = new LogCapture();
  const app = await NestFactory.createApplicationContext(
    AppModule.forRoot({ config, logStream: logs, background: options.background ?? true }),
    { bufferLogs: true },
  );
  app.useLogger(app.get(Logger));
  return { app, config, logs, close: () => app.close() };
}

/** Empties all notifications tables between tests and resets the stub Catalog. */
export async function resetDb(infra: Infra): Promise<void> {
  await infra.admin.query('TRUNCATE users, bookings, venues, emails, inbox');
  infra.catalog.respond({ status: 404 });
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

/** Publishes the event and waits until its inbox row exists, i.e. it was processed. */
export async function publishAndWait(infra: Infra, event: KnownEvent): Promise<void> {
  await publishEvent(infra, event);
  await waitFor(async () => {
    const { rowCount } = await infra.admin.query('SELECT 1 FROM inbox WHERE event_id = $1', [
      event.eventId,
    ]);
    return rowCount === 1;
  });
}

type EventOf<T extends KnownEvent['type']> = Extract<KnownEvent, { type: T }>;

/** A valid event of the given type; `data` overrides fields. */
export function makeEvent<T extends KnownEvent['type']>(
  type: T,
  data: Partial<EventOf<T>['data']>,
  eventId: string = randomUUID(),
): EventOf<T> {
  const base = {
    bookingId: randomUUID(),
    venueId: randomUUID(),
    resourceId: randomUUID(),
    startsAt: '2027-01-15T18:00:00.000Z',
    endsAt: '2027-01-15T19:00:00.000Z',
  };
  const defaults: Record<string, object> = {
    'user.registered': { userId: randomUUID(), email: 'client@reservo.local', role: 'client' },
    'booking.held': {
      ...base,
      userId: randomUUID(),
      holdExpiresAt: '2027-01-15T17:10:00.000Z',
      price: 2400,
      currency: 'EUR',
    },
    'booking.confirmed': { ...base, userId: randomUUID() },
    'booking.cancelled': base,
  };
  return {
    eventId,
    type,
    version: 1,
    occurredAt: new Date().toISOString(),
    data: { ...defaults[type], ...data },
  } as unknown as EventOf<T>;
}
