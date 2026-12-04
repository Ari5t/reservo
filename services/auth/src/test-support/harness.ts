import 'reflect-metadata';
import { Writable } from 'node:stream';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RabbitMQContainer, type StartedRabbitMQContainer } from '@testcontainers/rabbitmq';
import { Logger } from 'nestjs-pino';
import pg from 'pg';
import { AppModule, type AppOptions } from '../app.module.js';
import type { AuthConfig } from '../config.js';
import { runMigrations } from '../db/migrate.js';
import { testConfig } from './config.js';

/** Same images as infra/docker-compose.yml. */
const POSTGRES_IMAGE = 'pgvector/pgvector:0.8.7-pg16';
const RABBITMQ_IMAGE = 'rabbitmq:4.4.1-management-alpine';
const AUTH_DB_PASSWORD = 'test-auth-password';

export interface Infra {
  postgres: StartedPostgreSqlContainer;
  rabbit: StartedRabbitMQContainer;
  /** Superuser pool, for assertions on raw tables. */
  admin: pg.Pool;
  /** Connection string for the `auth` role, like the service uses. */
  authDatabaseUrl: string;
  stop(): Promise<void>;
}

/**
 * Starts Postgres and RabbitMQ, creates the `auth` role and database the way
 * infra/postgres/init does, and applies the committed migrations as that role.
 */
export async function startInfra(): Promise<Infra> {
  const [postgres, rabbit] = await Promise.all([
    new PostgreSqlContainer(POSTGRES_IMAGE).start(),
    new RabbitMQContainer(RABBITMQ_IMAGE).start(),
  ]);
  const superuser = new pg.Pool({ connectionString: postgres.getConnectionUri() });
  await superuser.query(`CREATE ROLE auth LOGIN PASSWORD '${AUTH_DB_PASSWORD}'`);
  await superuser.query('CREATE DATABASE auth OWNER auth');
  await superuser.query('REVOKE CONNECT ON DATABASE auth FROM PUBLIC');
  await superuser.end();

  const authDatabaseUrl = `postgres://auth:${AUTH_DB_PASSWORD}@${postgres.getHost()}:${postgres.getPort()}/auth`;
  await runMigrations(authDatabaseUrl);
  const admin = new pg.Pool({
    connectionString: `postgres://${postgres.getUsername()}:${postgres.getPassword()}@${postgres.getHost()}:${postgres.getPort()}/auth`,
  });
  return {
    postgres,
    rabbit,
    admin,
    authDatabaseUrl,
    async stop() {
      await admin.end();
      await Promise.all([postgres.stop(), rabbit.stop()]);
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

export interface RunningApp {
  app: INestApplication;
  url: string;
  config: AuthConfig;
  logs: LogCapture;
  close(): Promise<void>;
}

/** Boots the real app against the test infra on a random port. */
export async function startApp(
  infra: Infra,
  options: {
    env?: Record<string, string>;
    relay?: boolean;
    configure?: (module: ReturnType<typeof AppModule.forRoot>) => void;
  } & Partial<Pick<AppOptions, 'logStream'>> = {},
): Promise<RunningApp> {
  const config = testConfig({
    AUTH_DATABASE_URL: infra.authDatabaseUrl,
    RABBITMQ_URL: infra.rabbit.getAmqpUrl(),
    LOG_LEVEL: 'debug',
    ...options.env,
  });
  const logs = new LogCapture();
  const module = AppModule.forRoot({ config, logStream: logs, relay: options.relay ?? false });
  options.configure?.(module);
  const app = await NestFactory.create(module, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  await app.listen(0, '127.0.0.1');
  return {
    app,
    url: await app.getUrl(),
    config,
    logs,
    close: () => app.close(),
  };
}

/** Empties all auth tables between tests. */
export async function resetDb(infra: Infra): Promise<void> {
  await infra.admin.query('TRUNCATE users, refresh_tokens, outbox CASCADE');
}
