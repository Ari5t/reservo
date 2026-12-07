import 'reflect-metadata';
import { Writable } from 'node:stream';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RabbitMQContainer, type StartedRabbitMQContainer } from '@testcontainers/rabbitmq';
import type { UserRole } from '@reservo/contracts';
import { Redis } from 'ioredis';
import { Logger } from 'nestjs-pino';
import pg from 'pg';
import { GenericContainer, type StartedTestContainer } from 'testcontainers';
import { AppModule } from '../app.module.js';
import type { CatalogConfig } from '../config.js';
import { runMigrations } from '../db/migrate.js';
import type { Clock } from '../tokens.js';
import { type KeyPair, keyPair, signToken, testConfig } from './config.js';

/** Same images as infra/docker-compose.yml. */
const POSTGRES_IMAGE = 'pgvector/pgvector:0.8.7-pg16';
const RABBITMQ_IMAGE = 'rabbitmq:4.4.1-management-alpine';
const REDIS_IMAGE = 'redis:8.8.4-alpine';
const CATALOG_DB_PASSWORD = 'test-catalog-password';

export interface Infra {
  postgres: StartedPostgreSqlContainer;
  rabbit: StartedRabbitMQContainer;
  redis: StartedTestContainer;
  redisUrl: string;
  /** Superuser pool on the catalog database, for assertions on raw tables. */
  admin: pg.Pool;
  /** Connection string for the `catalog` role, like the service uses. */
  catalogDatabaseUrl: string;
  /** Auth's key pair: tests sign tokens with the private key. */
  keys: KeyPair;
  stop(): Promise<void>;
}

/**
 * Starts Postgres, Redis and RabbitMQ, creates the `catalog` role and database the way
 * infra/postgres/init does, and applies the committed migrations as that role.
 */
export async function startInfra(): Promise<Infra> {
  const [postgres, rabbit, redis] = await Promise.all([
    new PostgreSqlContainer(POSTGRES_IMAGE).start(),
    new RabbitMQContainer(RABBITMQ_IMAGE).start(),
    new GenericContainer(REDIS_IMAGE).withExposedPorts(6379).start(),
  ]);
  const superuser = new pg.Pool({ connectionString: postgres.getConnectionUri() });
  await superuser.query(`CREATE ROLE catalog LOGIN PASSWORD '${CATALOG_DB_PASSWORD}'`);
  await superuser.query('CREATE DATABASE catalog OWNER catalog');
  await superuser.query('REVOKE CONNECT ON DATABASE catalog FROM PUBLIC');
  await superuser.end();

  const host = `${postgres.getHost()}:${postgres.getPort()}`;
  const catalogDatabaseUrl = `postgres://catalog:${CATALOG_DB_PASSWORD}@${host}/catalog`;
  await runMigrations(catalogDatabaseUrl);
  const admin = new pg.Pool({
    connectionString: `postgres://${postgres.getUsername()}:${postgres.getPassword()}@${host}/catalog`,
  });
  return {
    postgres,
    rabbit,
    redis,
    redisUrl: `redis://${redis.getHost()}:${redis.getMappedPort(6379)}`,
    admin,
    catalogDatabaseUrl,
    keys: keyPair(),
    async stop() {
      await admin.end();
      // allSettled: a test may have stopped a container already.
      await Promise.allSettled([postgres.stop(), rabbit.stop(), redis.stop()]);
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
  config: CatalogConfig;
  logs: LogCapture;
  /** A signed access token for a user, owner by default. */
  token(sub: string, role?: UserRole): Promise<string>;
  close(): Promise<void>;
}

/** Boots the real app against the test infra on a random port. */
export async function startApp(
  infra: Infra,
  options: { env?: Record<string, string>; background?: boolean; clock?: Clock } = {},
): Promise<RunningApp> {
  const config = testConfig(infra.keys.publicKey, {
    CATALOG_DATABASE_URL: infra.catalogDatabaseUrl,
    RABBITMQ_URL: infra.rabbit.getAmqpUrl(),
    REDIS_URL: infra.redisUrl,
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
    token: (sub, role = 'owner') => signToken(infra.keys.privateKey, { sub, role }),
    close: () => app.close(),
  };
}

/** Empties all catalog tables and the cache between tests. */
export async function resetDb(infra: Infra): Promise<void> {
  await infra.admin.query(
    `TRUNCATE venues, resources, services, service_resources, opening_hours, schedule_exceptions,
       pricing_rules, pricing_rule_days, busy_intervals, outbox, inbox CASCADE`,
  );
  const redis = new Redis(infra.redisUrl);
  await redis.flushall();
  redis.disconnect();
}
